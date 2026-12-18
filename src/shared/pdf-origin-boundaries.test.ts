import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

it('o download não decide o formato a partir de flags legadas da URL', () => {
  const route = read('../pages/api/generate-pdf.ts');
  assert.doesNotMatch(route, /searchParams\.get\(['"](?:formato|modo)['"]\)/);
  assert.match(route, /isFree: \(analysis as any\)\.is_free === true/);
});

it('o cartão sintético conserva o painel, mas não oferece download', () => {
  const dashboard = read('../frontend/components/app/dashboard/AppDashboard.tsx');
  const home = read('../pages/app/index.astro');
  const result = read('../pages/app/resultado/[id].astro');
  assert.match(home, /birthComparisonOnly: true,[\s\S]*resultadoHrefOverride: .*\?modo=nascimento/);
  assert.match(dashboard, /!activeSlide\.birthComparisonOnly && \([\s\S]*<PDFFeedbackButton/);
  assert.match(dashboard, /href=\{resultadoHref\}[\s\S]*Ver Painel de Análise/);
  assert.match(result, /showActions=\{analysis\.status === 'complete' && \(!forceBirthMode \|\| isFree\)\}/);
});
