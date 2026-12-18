import assert from 'node:assert/strict';
import { test } from 'node:test';
import { neutralAnalysisComplete } from './neutral-analysis-complete.mjs';

const sample = {
  nodeName: 'user.analysis_complete',
  versionId: '43bedce9-928d-4b77-aa96-b7bf193e0e1b',
  subject: '=✨ Sua análise do Nome Social está pronta!',
  html: '<header><img src="https://example.test/email-icons/v1/user.analysis_complete-icon.png" alt=""></header>'
    + '<p>Sua análise do Nome Social está pronta.</p><p>Nome Social</p>'
    + `<a href="{{ linkValido ? link : 'https://www.nomemagnetico.com.br/app/analise/nome-social' }}">Ver minha análise</a>`,
};

test('neutraliza apenas as três referências e a URL de fallback, preservando o ícone e o deep link válido', () => {
  const output = neutralAnalysisComplete(sample);
  assert.equal(output.subject, '=✨ Sua análise está pronta!');
  assert.equal(output.html,
    '<header><img src="https://example.test/email-icons/v1/user.analysis_complete-icon.png" alt=""></header>'
    + '<p>Sua análise está pronta.</p><p>Análise concluída</p>'
    + `<a href="{{ linkValido ? link : 'https://www.nomemagnetico.com.br/app/analises' }}">Ver minha análise</a>`);
});

test('recusa outros eventos ou versões, inclusive pagamento e reembolso', () => {
  for (const nodeName of ['payment.confirmed', 'refund.requested']) {
    assert.throws(() => neutralAnalysisComplete({ ...sample, nodeName }), /exclusiva/);
  }
  assert.throws(() => neutralAnalysisComplete({ ...sample, versionId: 'outra' }), /exclusiva/);
});

test('não gera patch parcial nem sobrescreve HTML já revisado ou com alvos ambíguos', () => {
  assert.throws(() => neutralAnalysisComplete({ ...sample, subject: 'Outro assunto' }), /divergente/);
  assert.throws(() => neutralAnalysisComplete({ ...sample, html: sample.html + '<p>Nome Social</p>' }), /divergente/);
  assert.throws(() => neutralAnalysisComplete({ ...sample, html: '<p>Análise concluída</p>' }), /divergente/);
});
