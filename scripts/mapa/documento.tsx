import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { validar, type Snapshot } from './snapshot';

function uri(arquivo: string, tipo: string) {
  return 'data:' + tipo + ';base64,' + readFileSync(arquivo, 'base64');
}
const marca = uri('public/logo-nm-header.svg', 'image/svg+xml');
const onda = uri('docs/assets/logos-produtos/mapa.svg', 'image/svg+xml');
const css = `
@font-face{font-family:Inter;src:url(${uri('public/fonts/Inter-Regular.woff','font/woff')})}
@font-face{font-family:Cinzel;font-weight:bold;src:url(${uri('public/fonts/Cinzel-Bold.ttf','font/ttf')})}
` + readFileSync(new URL('./documento.css', import.meta.url), 'utf8');

const data = (iso: string) => iso.split('-').reverse().join('/');
const pendente = 'Interpretação pendente de validação.';

function Documento({ s }: { s: Snapshot }): React.ReactElement {
  const versao = `Versão ${s.versao} · Textos ${s.textos} · ${s.modelo} · Motor ${s.motor}`;
  return <html lang="pt-BR">
    <head>
      <meta charSet="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
      <title>Mapa Magnético · Amostra fictícia</title>
      <style dangerouslySetInnerHTML={{ __html: css }}/>
    </head>
    <body>
      <main>
        <small>Amostra fictícia · Dados e textos de exemplo</small>
        <h1><img src={onda} alt=""/>Mapa Magnético</h1>
        <p>{s.nomeNascimento} · Nascimento em {data(s.nascimento)}</p>
        <small>Referência {data(s.referencia)} · {versao}</small>
        <nav><button data-view="inicio">Números</button><button data-view="capitulo">Capítulos</button>
          <button data-view="pdf">Imprimir</button></nav>
        <section id="inicio">
          <h2>Seus números</h2><p>Escolha um número para abrir o capítulo.</p>
          <div className="cards">{s.capitulos.map((c, i) =>
            <button key={i} data-index={i}><strong>{c.numero}</strong>{c.titulo}<span>{c.resumo}</span> Ler capítulo →</button>)}</div>
        </section>
        <section id="capitulo" hidden>
          {s.capitulos.map((c, i) => <article key={i} hidden>
            <small>Capítulo {i + 1} de {s.capitulos.length}</small>
            <h2>{c.titulo} · {c.numero}</h2><b>{c.resumo}</b><p>{c.leitura ?? pendente}</p>
          </article>)}
          <nav><button id="anterior">Anterior</button><button id="proximo">Próximo</button>
            <button data-view="pdf">Prévia A4</button></nav>
        </section>
        <section id="pdf" hidden>
          <nav><button id="voltar">Fechar prévia</button><button id="print">Imprimir A4</button>
            <a href="/amostra.pdf" download>Baixar PDF</a></nav>
        </section>
      </main>
      <div id="folhas">
        <section className="folha capa">
          <header><img src={marca} alt="Nome Magnético"/>Amostra fictícia</header>
          <img className="onda" src={onda} alt=""/>
          <div className="titulo"><h1>Mapa Magnético</h1>Mapa Cabalístico Completo</div>
          <div className="nome"><b>{s.nomeNascimento}</b>Nascimento: {data(s.nascimento)}</div>
          <footer><a href="https://nomemagnetico.com.br">nomemagnetico.com.br</a>
            <a href="mailto:contato@nomemagnetico.com.br">contato@nomemagnetico.com.br</a></footer>
        </section>
      </div>
      <template>
        <section className="folha miolo">
          <header>Mapa Magnético <span>Amostra fictícia · Referência {data(s.referencia)}</span></header>
          <div className="fluxo"/>
          <footer>{versao}<span/></footer>
        </section>
      </template>
      <div id="blocos">
        <article><h2>Sumário</h2>
          {['Orientação', ...s.capitulos.map(c => c.titulo), 'Conclusão'].map((titulo,i) =>
            <div className="linha" key={i}>{titulo}<span/></div>)}
        </article>
        <article><h2>Orientação</h2>
          <ol><li>Confira o nome de nascimento e a data na capa.</li>
            <li>Use o sumário para localizar cada capítulo.</li>
            <li>Leia as perguntas como exemplos fictícios. Os números são ilustrativos e não representam um cálculo.</li></ol>
        </article>
        {s.capitulos.map((c,i) => <article key={i}>
          <h2>{c.titulo} · {c.numero}</h2><b>{c.resumo}</b><p>{c.leitura ?? pendente}</p>
        </article>)}
        <article><h2>Conclusão</h2>{s.conclusao.paragrafos.map((t,i) => <p key={i}>{t}</p>)}</article>
      </div>
    </body>
  </html>;
}

// Adaptação de splitIntoPagesReal do VibraWeb. Blocos curtos e indivisíveis.
// Mede com as fontes definitivas e reserva a altura do rodapé em cada folha.
async function paginar() {
  await document.fonts.ready;
  const folhas = document.querySelector('#folhas')!;
  const modelo = document.querySelector('template')!.content;
  const blocos = document.querySelector('#blocos')!;
  const linhas = blocos.querySelectorAll('.linha span');
  const paginador = {
    novaFolha() {
      folhas.append(modelo.cloneNode(true));
      return folhas.lastElementChild!.querySelector<HTMLElement>(".fluxo")!;
    },
  };
  let fluxo = paginador.novaFolha();
  for (const [i, bloco] of Array.from(blocos.children).entries()) {
    if (i === 2) fluxo = paginador.novaFolha(); // Capítulos começam depois da orientação.
    fluxo.append(bloco);
    if (fluxo.scrollHeight <= fluxo.clientHeight) continue;
    if (fluxo.childElementCount === 1) throw new Error('Bloco excede A4');
    fluxo = paginador.novaFolha();
    fluxo.append(bloco);
    if (fluxo.scrollHeight > fluxo.clientHeight) throw new Error('Bloco excede A4');
  }

  // Se só sobrou a conclusão, tente trazer o último capítulo sem isolar o anterior.
  const paginas = folhas.querySelectorAll<HTMLElement>('.fluxo');
  const anterior = paginas[paginas.length - 2];
  if (paginas.length > 2 && fluxo.childElementCount === 1 && anterior.childElementCount > 2) {
    const ultimo = anterior.lastElementChild!;
    fluxo.prepend(ultimo);
    if (fluxo.scrollHeight > fluxo.clientHeight) anterior.append(ultimo);
  }

  let indice = -1; // O próprio sumário não é uma entrada.
  paginas.forEach((pagina, i) => {
    for (let j = 0; j < pagina.childElementCount; j++) {
      if (indice >= 0) linhas[indice].textContent = String(i + 2);
      indice++;
    }
    if (pagina.scrollHeight > pagina.clientHeight) throw new Error('Folha excede A4');
  });
  blocos.remove();
  document.querySelectorAll('.miolo footer span').forEach((el,i) => {
    el.textContent = (i + 2) + ' / ' + folhas.childElementCount;
  });
}

export async function renderizar(entrada: unknown) {
  const s = validar(entrada);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
  try {
    const page = await browser.newPage({ offline: true });
    await page.setContent('<!doctype html>' + renderToStaticMarkup(<Documento s={s}/>));
    await page.evaluate(paginar);
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    await page.locator('#folhas').evaluate(el => el.setAttribute('hidden', ''));
    const html = (await page.content()).replace('</body>', '<script src="/leitor.js"></script></body>');
    return { html, pdf };
  } finally {
    await browser.close();
  }
}
