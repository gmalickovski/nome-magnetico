import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { owns } from '../../src/backend/account/access.ts';
import { permite, preparar } from '../mapa/candidato.ts';
import { confirmar } from './biblioteca.mjs';

export function exigirEnsaio() {
  if (process.env.NODE_ENV !== 'test' || process.env.NM_MAPA_ENSAIO !== '1' || !process.env.NODE_TEST_CONTEXT)
    throw new Error('Ensaio desativado');
}

const js = ts.transpileModule(readFileSync(new URL('../mapa/leitor.ts', import.meta.url), 'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const formulario = (acao, texto) =>
  '<form method="post" action="/' + acao + '"><button>' + texto + '</button></form>';
const baixar = /<a [^>]*href="\/amostra\.pdf"[^>]*>Baixar PDF<\/a>/;

export async function servidor(t, banco, sessoes, estado) {
  exigirEnsaio();
  const server = createServer((req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; img-src data:; font-src data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    atender(req, res).catch(() => res.writeHead(409).end());
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const host = '127.0.0.1:' + server.address().port;
  const origem = 'http://' + host;
  const previas = new Map();
  let ocupado = false;

  async function atender(req, res) {
    const negar = () => res.writeHead(403).end();
    const sessao = sessoes.get(req.headers.cookie);
    if (req.headers.host !== host || !sessao || !owns(sessao.scope) || sessao.scope.ownerId !== 'um' ||
        ['same-site', 'cross-site'].includes(req.headers['sec-fetch-site']) ||
        (req.method === 'POST' && req.headers.origin !== origem)) return negar();

    const { scope } = sessao;
    const fonte = async ownerId => {
      estado.consultas++;
      return { ownerId, grants: sessao.grants, legacy: sessao.legacy };
    };
    const podeLer = async v => sessao.leitura?.has(v) === true &&
      await permite(scope, fonte, v, 'pdf') && await permite(scope, fonte, v, 'chapter');
    const podeGerar = async v => sessao.geracao === v && v === estado.revisao && await podeLer(v);
    const caminho = req.method + ' ' + req.url;
    const chave = v => ['demo', scope.ownerId, 'exemplo', v];
    const filtro = 'tenant=$1 AND titular=$2 AND mapa=$3 AND versao=$4';
    const redirecionar = local => res.writeHead(303, { Location: local }).end();

    if (caminho === 'GET /leitor.js') {
      return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(js);
    }
    if (caminho === 'GET /') {
      let html = '<meta charset="utf-8"><h1>Biblioteca fictícia</h1>';
      for (const v of [1, 2]) {
        if (!await podeLer(v)) continue;
        if ((await banco.leitor.query('SELECT 1 FROM mapa_ensaio.biblioteca WHERE ' + filtro, chave(v))).rowCount)
          html += '<a href="/edicao/' + v + '">Versão ' + v + '</a>';
        else if (await podeGerar(v)) html += formulario('preparar', 'Preparar versão ' + v);
      }
      return res.end(html);
    }
    const leitura = /^GET \/(edicao|pdf)\/([12])$/.exec(caminho);
    if (leitura) {
      const v = Number(leitura[2]);
      if (!await podeLer(v)) return negar();
      const coluna = leitura[1] === 'pdf' ? 'pdf' : 'html';
      const { rows } = await banco.leitor.query('SELECT ' + coluna + ' FROM mapa_ensaio.biblioteca WHERE ' + filtro, chave(v));
      if (!rows.length) return negar();
      if (coluna === 'html') return res.end(rows[0].html.replace('/amostra.pdf', '/pdf/' + v));
      return res.writeHead(200, { 'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="amostra.pdf"' }).end(rows[0].pdf);
    }
    if (caminho === 'POST /abandonar') {
      previas.delete(sessao);
      return redirecionar('/');
    }
    if (caminho === 'POST /preparar') {
      const versao = estado.revisao;
      if (!await podeGerar(versao) || ocupado) return negar();
      ocupado = true;
      try {
        if ((await banco.leitor.query('SELECT 1 FROM mapa_ensaio.biblioteca WHERE ' + filtro, chave(versao))).rowCount)
          return redirecionar('/edicao/' + versao);
        let previa = previas.get(sessao);
        if (previa?.pedido.versao !== versao) {
          estado.geracoes++;
          const pedido = { tenant: 'demo', titular: scope.ownerId, mapa: 'exemplo', versao };
          previa = await preparar(pedido, scope, estado.perfil, estado.cenario, () => estado.chamadas++);
          if (!await podeGerar(versao)) return negar();
          previas.set(sessao, previa);
        }
        if (!baixar.test(previa.html)) return negar();
        previa.nonce = randomUUID();
        return res.end(previa.html.replace(baixar, formulario('confirmar', 'Confirmar versão')
          .replace('</form>', '<input type="hidden" name="chave" value="' + previa.nonce + '"></form>'))
          .replace('</main>', formulario('abandonar', 'Descartar prévia') + '</main>'));
      } finally { ocupado = false; }
    }
    if (caminho === 'POST /confirmar') {
      const previa = previas.get(sessao);
      if (!previa || ocupado) return negar();
      let corpo = '';
      for await (const parte of req) {
        corpo += parte;
        if (corpo.length > 60) return negar();
      }
      const v = previa.pedido.versao;
      if (corpo !== 'chave=' + previa.nonce || !await podeGerar(v) ||
          ocupado || previa !== previas.get(sessao)) return negar();
      ocupado = true;
      try {
        await confirmar(banco.escritor, previa);
        previas.delete(sessao);
        return redirecionar('/edicao/' + v);
      } finally { ocupado = false; }
    }
    return negar();
  }
  return origem;
}
