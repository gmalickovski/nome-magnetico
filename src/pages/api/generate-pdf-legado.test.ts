import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { it, mock } from 'node:test';
import type { APIContext } from 'astro';

const comprada = {
  id: 'antiga', user_id: 'titular', product_type: 'nome_social', status: 'complete',
  score_version: 'v3', created_at: '2026-11-22T12:00:00Z',
  nome_completo: 'Cauê Lima', data_nascimento: '1990-10-15',
  nome_harmonizado: 'Cauê Sol Lima',
  frequencias_numeros: { ranking: {
    nomeNascimento: 'Cauê Lima', dataNascimento: '15/10/1990',
    melhorNome: { nomeCompleto: 'Cauê Sol Lima' },
    nomesCandidatos: [{ nomeCompleto: 'Cauê Sol Lima', origemSugerida: 'usuario' }],
  } },
  analise_texto: '## 2. CONCLUSÃO\n\nConclusão fictícia preservada.',
};
mock.module('../../backend/db/analyses', { namedExports: {
  getAnalysis: async () => structuredClone(comprada), getMagneticNames: async () => [],
} });
mock.module('../../backend/textos/textos-service', { namedExports: {
  atualizarTextos: async () => ({ versao: 'fixture' }), comTextosAtuais: (a: unknown) => a,
} });
mock.module('../../backend/payments/prices', { namedExports: { getEffectivePrice: mock.fn() } });
mock.module('../../backend/utils/error-logger', { namedExports: {
  logError: ({ error }: { error: Error }) => { throw error; },
} });

it('GET do PDF pago sem versão de método, em processo frio', async () => {
  const { GET } = await import('./generate-pdf');
  const resposta = await GET({
    url: new URL('http://localhost/api/generate-pdf?id=antiga'),
    locals: { user: { id: 'titular', email_confirmed_at: '2026-01-01' } },
  } as unknown as APIContext);
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get('X-PDF-Template'), 'nome-social');
  const doc = spawnSync('pdftotext', ['-layout', '-', '-'], {
    input: Buffer.from(await resposta.arrayBuffer()), encoding: 'utf8',
  });
  assert.equal(doc.status, 0, doc.stderr);
  const texto = doc.stdout.replace(/\s+/g, ' ');
  assert.match(texto, /Expressão 4 para 8/);
  assert.match(texto, /Motivação 3 para 1/);
  assert.match(texto, /Cauê Lima — Parte 1/);
});
