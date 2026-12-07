import assert from 'node:assert/strict';
import test from 'node:test';
import type { APIContext } from 'astro';
import { editarTextoOps, acaoTextoSchema, detalharTextoOps } from './textos';
import { GET as listar } from '../../pages/api/ops/textos';
import { GET as detalhe, PATCH } from '../../pages/api/ops/textos/[id]';
import { classifyAdminPath } from '../security/adminHost';

const id = '09b64930-2dbc-457c-9050-1f713b6f131f';
const stamp = '2026-12-06T10:11:12.123456+00:00';
const original = { titulo: 'Original', resumo: 'Resumo', texto: 'Texto original.', blocos: {} };
const novo = { ...original, texto: 'Novo texto para revisão.' };
type Banco = NonNullable<Parameters<typeof editarTextoOps>[3]>;

function memoria() {
  let t = 0;
  let perderCorrida = false;
  const ficha = {
    id, publico: 'geral', categoria: 'destino', chave: '1', publicado: true, versao: 1,
    updated_at: stamp, rascunho: null as typeof original | null, ...original,
  };
  const historico = [{ texto_id: id, versao: 1, conteudo: original, publicado_em: stamp }];
  const banco = {
    from(tabela: string) {
      const filtros = new Map<string, unknown>();
      let alteracao: Record<string, unknown> | undefined;
      const dados = () => (tabela.endsWith('_historico') ? historico : [ficha])
        .filter((r) => Object.entries(r).every(([k, v]) => !filtros.has(k) || filtros.get(k) === v) &&
          (!filtros.has('texto_id') || 'texto_id' in r));
      const q = {
        select() { return q; },
        eq(k: string, v: unknown) { filtros.set(k, v); return q; },
        order() { return q; },
        async limit(n: number) { return { data: dados().slice(0, n), error: null }; },
        update(patch: Record<string, unknown>) { alteracao = patch; return q; },
        async maybeSingle() {
          const r = dados()[0];
          if (!r || (alteracao && perderCorrida)) return { data: null, error: null };
          if (alteracao) {
            const mudou = ['titulo', 'resumo', 'texto', 'blocos'].some(
              (k) => k in alteracao! && JSON.stringify(alteracao![k]) !== JSON.stringify(ficha[k as keyof typeof ficha]),
            );
            Object.assign(ficha, alteracao, { updated_at: '2026-12-06T12:00:0' + (++t) + '+00:00' });
            if (mudou) {
              ficha.versao++;
              historico.push({ texto_id: id, versao: ficha.versao, publicado_em: ficha.updated_at,
                conteudo: { titulo: ficha.titulo, resumo: ficha.resumo, texto: ficha.texto, blocos: ficha.blocos } });
            }
          }
          return { data: structuredClone(r), error: null };
        },
      };
      return q;
    },
  } as unknown as Banco;
  let invalidacoes = 0;
  const executar = (acao: unknown) =>
    editarTextoOps(id, acaoTextoSchema.parse(acao), id, banco, () => { invalidacoes++; });
  return { ficha, historico, banco, executar, invalidacoes: () => invalidacoes, corrida: () => { perderCorrida = true; } };
}

test('DEV-362: salvar rascunho, publicar, recuperar v1 e publicar como nova versão', async () => {
  const m = memoria();
  let r = await m.executar({ acao: 'salvar', atualizadoEm: stamp, conteudo: novo });
  assert.equal(r.texto, original.texto);
  assert.equal(r.rascunho?.texto, novo.texto);
  assert.equal(m.historico.length, 1);
  assert.equal(m.invalidacoes(), 0);

  r = await m.executar({ acao: 'publicar', atualizadoEm: r.updated_at });
  assert.equal(r.texto, novo.texto);
  assert.equal(r.rascunho, null);
  assert.equal(r.versao, 2);
  assert.equal(m.invalidacoes(), 1);

  r = await m.executar({ acao: 'restaurar', atualizadoEm: r.updated_at, versao: 1 });
  assert.equal(r.texto, novo.texto);
  assert.equal(r.rascunho?.texto, original.texto);
  assert.equal(m.invalidacoes(), 1);
  r = await m.executar({ acao: 'publicar', atualizadoEm: r.updated_at });
  assert.equal(r.texto, original.texto);
  assert.equal(r.versao, 3);
  const detalhe = await detalharTextoOps(id, m.banco);
  assert.equal(detalhe.versoes.length, 3);
  assert.equal(m.invalidacoes(), 2);
});

test('DEV-362: descarta publicação sem rascunho ou sem revisão de texto', async () => {
  const m = memoria();
  await assert.rejects(m.executar({ acao: 'publicar', atualizadoEm: stamp }), { status: 422 });
  const r = await m.executar({ acao: 'salvar', atualizadoEm: stamp, conteudo: { ...novo, texto: 'Diagnóstico.' } });
  await assert.rejects(m.executar({ acao: 'publicar', atualizadoEm: r.updated_at }), { status: 422 });
  assert.equal(m.ficha.texto, original.texto);
  assert.equal(m.invalidacoes(), 0);
});

test('DEV-362: valida blocos e não ignora conflito de edição ou versão ausente', async () => {
  const m = memoria();
  await assert.rejects(m.executar({ acao: 'salvar', atualizadoEm: stamp, conteudo: { ...novo, blocos: { desconhecido: 'x' } } }), { status: 422 });
  await assert.rejects(m.executar({ acao: 'restaurar', atualizadoEm: stamp, versao: 2 }), { status: 404 });
  await assert.rejects(m.executar({ acao: 'salvar', atualizadoEm: '2026-12-06T10:11:12Z', conteudo: novo }), { status: 409 });
  m.corrida();
  await assert.rejects(m.executar({ acao: 'salvar', atualizadoEm: stamp, conteudo: novo }), { status: 409 });
  assert.equal(m.ficha.rascunho, null);
});

function contexto(host: string, metodo = 'GET', origin?: string, contentType = 'application/json') {
  const request = new Request('http://' + host + '/api/ops/textos', { method: metodo,
    headers: { host, 'content-type': contentType, ...(origin ? { origin } : {}) } });
  return { request, params: { id }, url: new URL(request.url), locals: {} } as unknown as APIContext;
}

test('DEV-362: /textos é staff; APIs rejeitam host público, sessão ausente e origem estrangeira', async () => {
  assert.deepEqual(classifyAdminPath('/textos'), { kind: 'staff', publicPath: '/textos', internalPath: '/ops/textos' });
  for (const handler of [listar, detalhe]) {
    assert.equal((await handler(contexto('localhost'))).status, 403);
    const rejeitado = await handler(contexto('admin.localhost'));
    assert.equal(rejeitado.status, 401);
    assert.equal(rejeitado.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await PATCH(contexto('admin.localhost', 'PATCH', 'https://localhost'))).status, 403);
  assert.equal((await PATCH(contexto('admin.localhost', 'PATCH', undefined, 'text/plain'))).status, 415);
  assert.equal((await PATCH(contexto('admin.localhost', 'PATCH'))).status, 401);
});

test('despublicar preserva conteúdo, rascunho e histórico e permite republicar', async () => {
  const m = memoria();
  const antes = structuredClone(m.historico);
  const draft = await m.executar({ acao: 'salvar', atualizadoEm: stamp, conteudo: novo });
  const fora = await m.executar({ acao: 'despublicar', atualizadoEm: draft.updated_at });
  assert.equal(fora.publicado, false);
  assert.equal(fora.versao, 1);
  assert.equal(fora.texto, original.texto);
  assert.deepEqual(fora.rascunho, novo);
  assert.deepEqual(m.historico, antes);
  await assert.rejects(m.executar({ acao: 'despublicar', atualizadoEm: fora.updated_at }), { status: 409 });
  assert.equal(m.invalidacoes(), 1);
  const publicada = await m.executar({ acao: 'publicar', atualizadoEm: fora.updated_at });
  assert.equal(publicada.publicado, true);
  assert.equal(publicada.texto, novo.texto);
});

test('despublicação concorrente não retira o texto nem invalida o cache', async () => {
  const m = memoria();
  m.corrida();
  await assert.rejects(m.executar({ acao: 'despublicar', atualizadoEm: stamp }), { status: 409 });
  assert.equal(m.ficha.publicado, true);
  assert.equal(m.invalidacoes(), 0);
});
