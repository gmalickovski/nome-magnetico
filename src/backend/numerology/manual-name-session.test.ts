import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ManualNameSessions, ManualNameSessionError } from './manual-name-session';
import { buildClientBirthNamePanel } from './birth-name-panel';
import { normalizarChaveNome, validarNomeManual } from '../../shared/nome-social/manual-name-limits';
import type { CandidateSuggestion } from '../../frontend/components/app/chat/chat-types';

const context = { nomeNascimento: 'Alexandra Mendes Vale', dataNascimento: '07/03/1992', areaFoco: 'carreira_negocios', ondeAssinaRaw: ['contratos'] };
function candidate(nome: string): CandidateSuggestion {
  const panel = buildClientBirthNamePanel(nome, context.dataNascimento);
  return { id: nome, nome, origem: 'manual', score: panel.score, expressao: panel.expressao, compatibilidade: panel.compatibilidade ?? 'neutro', bloqueiosEliminados: 0, bloqueiosRestantes: panel.bloqueiosCount, arcanosPositivos: 0, dimensoes: { amor: 0, carreira: 0, espiritual: 0 }, panel };
}
const secret = () => 'segredo-de-teste';
const novoStore = (now = () => Date.now(), ttl?: number) => new ManualNameSessions(now, ttl, secret);

describe('DEV-299 avaliação manual por sessão', () => {
  it('mantém acentos relevantes e rejeita entrada inválida', () => {
    assert.notEqual(normalizarChaveNome('Ana'), normalizarChaveNome('Aná'));
    assert.equal(normalizarChaveNome(' Ana '), normalizarChaveNome('ANA'));
    for (const name of ['A', 'Ana 123', 'Ana Ⅷ', '<img>', 'Åna', 'Ǻna', 'Åna', 'Ana\nVale', 'A'.repeat(151)]) assert.ok(validarNomeManual(name), name);
    for (const name of ['Ana', 'Aná', 'D’Angelo', 'Maria-Clara']) assert.equal(validarNomeManual(name), null, name);
  });

  it('duplicata e erro não consomem; nota baixa é resultado válido', () => {
    const store = novoStore();
    const id = store.start('owner', 'chat', context);
    let calls = 0;
    const naComparacao = store.evaluate('owner', id, 'ANA VALE', () => { calls++; return candidate('ANA VALE'); }, ['Ana Vale']);
    assert.equal(naComparacao.duplicata, true);
    assert.equal(naComparacao.sessionId, id);
    assert.equal(calls, 0);
    assert.throws(() => store.evaluate('owner', id, 'Ana Rosa', () => { throw new Error('fixture'); }));
    assert.equal(store.get('owner', id).results.size, 0);
    const result = store.evaluate('owner', id, 'Ana Rosa', () => ({ ...candidate('Ana Rosa'), score: 1 }));
    assert.equal(result.candidate?.score, 1);
    assert.equal(result.used, 1);
    const again = store.evaluate('owner', result.sessionId, 'ANA ROSA', () => candidate('Ana Rosa'));
    assert.equal(again.duplicata, true);
    assert.equal(again.candidate?.nome, 'Ana Rosa');
    assert.equal(again.used, 1);
  });

  it('cota de cinco segue no token devolvido a cada nome', () => {
    const store = novoStore();
    let id = store.start('owner', 'chat', context);
    for (const nome of ['Ana Rosa', 'Ana Maria', 'Ana Vale', 'Ana Silva', 'Ana Santos']) id = store.evaluate('owner', id, nome, () => candidate(nome)).sessionId;
    assert.equal(store.get('owner', id).results.size, 5);
    assert.throws(() => store.evaluate('owner', id, 'Ana Prado', () => candidate('Ana Prado')), (e: unknown) => e instanceof ManualNameSessionError && e.code === 'limit');
  });

  it('DEV-421: token criado num processo vale no outro (pm2 em cluster)', () => {
    const processoA = novoStore();
    const processoB = novoStore();
    const id = processoA.start('owner', 'chat', context);
    const r = processoB.evaluate('owner', id, 'Ana Rosa', () => candidate('Ana Rosa'));
    assert.equal(r.duplicata, false);
    assert.equal(processoA.get('owner', r.sessionId).results.size, 1);
    assert.deepEqual(processoA.get('owner', r.sessionId).context, context);
  });

  it('nega titular diferente, token adulterado, segredo diferente, id antigo e expiração', () => {
    let now = 0; const store = novoStore(() => now, 100);
    const id = store.start('owner', 'chat', context);
    assert.throws(() => store.get('other', id), ManualNameSessionError);
    const [body, sig] = id.split('.');
    const forjado = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body!, 'base64url').toString()), o: 'other' })).toString('base64url');
    assert.throws(() => store.get('other', `${forjado}.${sig}`), ManualNameSessionError);
    assert.throws(() => new ManualNameSessions(() => now, 100, () => 'outro').get('owner', id), ManualNameSessionError);
    assert.throws(() => store.get('owner', '6f9c1f9e-2b1a-4c1e-9a43-0b6f2e9d7c11'), ManualNameSessionError);
    now = 101;
    assert.throws(() => store.get('owner', id), ManualNameSessionError);
  });
});
