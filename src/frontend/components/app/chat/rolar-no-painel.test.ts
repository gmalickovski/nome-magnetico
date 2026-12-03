import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolarNoPainel, travarRolagemDaMoldura } from './rolar-no-painel.ts';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const ler = (arquivo: string) => readFileSync(path.join(aqui, arquivo), 'utf8');

/** Elemento mínimo com o que a rolagem usa (sem DOM). */
function caixa(opts: { top: number; height: number; scrollTop?: number; scrollHeight?: number; pai?: unknown; painel?: boolean }) {
  const el = {
    scrollTop: opts.scrollTop ?? 0,
    scrollLeft: 0,
    clientHeight: opts.height,
    scrollHeight: opts.scrollHeight ?? opts.height,
    parentElement: opts.pai ?? null,
    classList: { contains: (c: string) => Boolean(opts.painel) && c === 'chat-scroll-pane' },
    rolagens: [] as number[],
    getBoundingClientRect: () => ({ top: opts.top, bottom: opts.top + opts.height, height: opts.height }),
    scrollTo: ({ top }: { top: number }) => {
      el.rolagens.push(top);
    },
    ouvintes: [] as Array<(e: unknown) => void>,
    addEventListener: (_t: string, f: (e: unknown) => void) => el.ouvintes.push(f),
    removeEventListener: () => {},
  };
  return el;
}

describe('DEV-371 · rolagem só dentro do painel do chat', () => {
  it('o chat e a lista de sugestões não usam scrollIntoView (ele rola a moldura junto)', () => {
    for (const arquivo of ['NomeSocialChat.tsx', 'SuggestionPicker.tsx']) {
      const src = ler(arquivo).replace(/\/\/.*$/gm, '');
      assert.doesNotMatch(src, /\.scrollIntoView\(/, arquivo);
    }
    const chat = ler('NomeSocialChat.tsx');
    assert.match(chat, /travarRolagemDaMoldura\(\[moldura, casca\]\)/);
    assert.match(chat, /<div ref=\{molduraRef\} className="w-full h-full min-h-0 flex flex-col overflow-hidden">/);
    assert.match(ler('SuggestionPicker.tsx'), /data-nm-sugestoes-sistema=""/);
  });

  it('leva o título para 12 px abaixo do topo do painel, sem passar do fim', () => {
    const painel = caixa({ top: 72, height: 700, scrollTop: 300, scrollHeight: 3000, painel: true });
    const titulo = caixa({ top: 572, height: 40, pai: painel });
    rolarNoPainel(titulo as unknown as Element, { suave: false });
    assert.deepEqual(painel.rolagens, [300 + 500 - 12]);

    const perto = caixa({ top: 72 + 2900, height: 40, pai: painel });
    rolarNoPainel(perto as unknown as Element, { suave: false });
    assert.equal(painel.rolagens.at(-1), 2300);
  });

  it('"nearest" não rola quando o elemento já está visível', () => {
    const painel = caixa({ top: 0, height: 700, scrollHeight: 3000, painel: true });
    rolarNoPainel(caixa({ top: 200, height: 100, pai: painel }) as unknown as Element, { bloco: 'nearest', suave: false });
    assert.deepEqual(painel.rolagens, []);
  });

  it('a moldura volta a zero se algo a rolar', () => {
    const moldura = caixa({ top: 0, height: 900 });
    travarRolagemDaMoldura([moldura as unknown as HTMLElement]);
    moldura.scrollTop = 860;
    moldura.ouvintes[0]!({ currentTarget: moldura });
    assert.equal(moldura.scrollTop, 0);
  });
});
