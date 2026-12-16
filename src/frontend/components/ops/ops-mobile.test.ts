import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { OpsResponsiveList } from './ui/OpsResponsiveList.tsx';

const opsDir = path.dirname(fileURLToPath(import.meta.url));

function listTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...listTsxFiles(full));
    } else if (entry.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

describe('DEV-392 · admin no celular', () => {
  it('OpsResponsiveList renderiza tabela desktop (hidden lg:block) e cards mobile (lg:hidden)', () => {
    const rows = [{ id: '1', email: 'teste@exemplo.com' }];
    const html = renderToStaticMarkup(
      React.createElement(OpsResponsiveList<{ id: string; email: string }>, {
        caption: 'Lista de teste',
        rows,
        getKey: (row) => row.id,
        columns: [
          {
            key: 'email',
            header: 'Email',
            cell: (row) => row.email,
          },
        ],
        renderCard: (row) => React.createElement('span', null, row.email),
        rowActions: () => React.createElement('button', { type: 'button' }, 'Ação'),
      }),
    );

    assert.match(html, /hidden lg:block[\s\S]*<table/);
    assert.match(html, /lg:hidden[\s\S]*<ul/);
    assert.ok(html.includes('teste@exemplo.com'));
  });

  it('componentes ops não usam min-w fixo de tabela, window.confirm nem border de seção', () => {
    const files = listTsxFiles(opsDir);
    assert.ok(files.length >= 10, 'deve encontrar os componentes de ops');

    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      const rel = path.relative(opsDir, file);
      assert.doesNotMatch(src, /min-w-\[[789]\d\dpx\]/, `${rel} não deve ter min-w fixo de tabela`);
      assert.doesNotMatch(src, /\bwindow\.confirm\b/, `${rel} não deve usar window.confirm`);
      assert.doesNotMatch(src, /border border-white\/10/, `${rel} não deve usar border border-white/10`);
      assert.doesNotMatch(src, /\bsetInterval\b/, `${rel} não deve usar setInterval (DEV-251)`);
    }
  });
});

it('DEV-472 · o link de recuperação do PDF só solicita o arquivo ao clicar', () => {
  const source = readFileSync(path.join(opsDir, '../app/AdminGeneralAnalysis.tsx'), 'utf8');
  const retryLink = source.match(/<a\b[^>]*href=\{pdfModal\.retryUrl\}[^>]*>/)?.[0];
  assert.ok(retryLink, 'O link deve reutilizar a URL da análise salva');
  assert.match(retryLink, /\bdata-astro-prefetch="false"/);
});
