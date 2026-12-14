import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildAccessLifecyclePayload } from '../lifecycle/access-lifecycle';
import { buildAppLoginRedirectPath } from '../../middleware/app-access';
import { createRenewalIntent, legacyRenewalOptions, resolveRenewalIntent, type RenewalAnchor } from './renewal-intent';

const secret = 'isolated-dev458-fixture-only';
const social = {
  id: 'aaaaaaaa-1111-4444-9999-aaaaaaaaaaaa', product_type: 'nome_social',
  ends_at: '2026-12-23T23:50:00+00:00', refunded_at: null,
};
const baby = {
  id: 'bbbbbbbb-1111-4444-9999-bbbbbbbbbbbb', product_type: 'nome_bebe',
  ends_at: '2026-12-29T00:00:00Z', refunded_at: '2026-12-01T00:00:00Z',
};
const query = (token: string | null = createRenewalIntent(social, 'd-7', secret)) => {
  const q = new URLSearchParams({ etapa: 'd-7', utm_source: 'brevo', utm_medium: 'email', utm_campaign: 'nmrenovd7' });
  if (token) q.set('r', token);
  return q;
};
const owned = (rows: RenewalAnchor[]) => async (id: string) => rows.find((row) => row.id === id) ?? null;
const noReplacement = async () => false;
const check = (q = query(), rows: RenewalAnchor[] = [social, baby]) => resolveRenewalIntent({
  query: q, getOwnedAnchor: owned(rows), hasReplacement: noReplacement,
}, secret);

describe('DEV-458: renovação vinculada ao período do aviso', () => {
  it('mantém Nome Social apesar de um Bebê mais recente e estornado', async () => {
    assert.deepEqual(await check(), { kind: 'eligible', productType: 'nome_social', etapa: 'd-7', token: query().get('r') });
  });

  it('mantém CTA e UTMs no redirecionamento real de login', async (t) => {
    const prev = process.env.INTERNAL_HMAC_SECRET;
    process.env.INTERNAL_HMAC_SECRET = secret;
    t.after(() => {
      if (prev === undefined) delete process.env.INTERNAL_HMAC_SECRET;
      else process.env.INTERNAL_HMAC_SECRET = prev;
    });
    const app = 'https://example.test';
    const payload = buildAccessLifecyclePayload({
      etapa: 'd-7', variant: null, email: 'fixture@example.test', firstName: 'Teste',
      productType: social.product_type, productName: 'Nome Social', startsAt: '2026-11-23T23:50:00Z',
      endsAt: social.ends_at, now: new Date('2026-12-16T23:50:00Z'),
      isTrialOrGift: false, appUrl: app, subscriptionId: social.id,
    });
    const cta = new URL(payload.renewUrl);
    const login = new URL(buildAppLoginRedirectPath(cta.pathname, cta.search), app);
    const afterLogin = new URL(login.searchParams.get('redirect')!, app);
    assert.equal(afterLogin.href, cta.href);
    assert.equal(afterLogin.searchParams.get('utm_campaign'), 'nmrenovd7');
    assert.equal(afterLogin.searchParams.get('utm_source'), 'brevo');
    assert.equal(afterLogin.searchParams.get('utm_medium'), 'email');
    assert.deepEqual(await check(afterLogin.searchParams), { kind: 'eligible', productType: 'nome_social', etapa: 'd-7', token: query().get('r') });
  });

  it('trata CTA genérico/reconstruído e acesso pela conta errada como neutros', async () => {
    assert.deepEqual(await check(query(null)), { kind: 'neutral' });
    assert.deepEqual(await check(query(), [baby]), { kind: 'neutral' });
  });

  it('permite escolher um acesso próprio no link legado, sem reaproveitar um token inválido', async () => {
    const legacy = query(null);
    const opts = await legacyRenewalOptions(legacy, async () => [social, { ...baby, refunded_at: null }], secret);
    assert.deepEqual(opts.map((row) => row.product), ['nome_social']);
    const chosen = new URL(opts[0].href, 'https://example.test');
    assert.equal(chosen.searchParams.get('utm_campaign'), 'nmrenovd7');
    assert.deepEqual(await check(chosen.searchParams), { kind: 'eligible', productType: 'nome_social', etapa: 'd-7', token: query().get('r') });
    assert.deepEqual(await legacyRenewalOptions(query('sintetico-invalido'), async () => {
      assert.fail('não deve consultar opções se um contexto assinado foi enviado');
    }, secret), []);
  });

  it('ignora parâmetros de produto fornecidos ao navegador', async () => {
    const q = query();
    q.set('product_type', 'nome_bebe');
    assert.deepEqual(await check(q), { kind: 'eligible', productType: 'nome_social', etapa: 'd-7', token: query().get('r') });
  });

  it('rejeita troca de período, estágio, assinatura ou query ambígua', async () => {
    const alteredEtapa = query();
    alteredEtapa.set('etapa', 'd-2');
    const duplicate = query();
    duplicate.append('r', duplicate.get('r')!);
    const forged = query(query().get('r')!.replace(social.id, baby.id));
    assert.deepEqual(await check(alteredEtapa), { kind: 'neutral' });
    assert.deepEqual(await check(duplicate), { kind: 'neutral' });
    assert.deepEqual(await check(forged, [social, { ...baby, refunded_at: null }]), { kind: 'neutral' });
    assert.deepEqual(await check(query(), [{ ...social, ends_at: '2027-01-01T12:00:00Z' }]), { kind: 'neutral' });
    assert.deepEqual(await check(query(), [{ ...social, refunded_at: baby.refunded_at }]), { kind: 'neutral' });
  });

  it('não autoriza novo checkout depois de renovação do mesmo acesso', async () => {
    assert.deepEqual(await resolveRenewalIntent({
      query: query(), getOwnedAnchor: owned([social]), hasReplacement: async (anchor) => {
        assert.equal(anchor.product_type, 'nome_social');
        assert.equal(anchor.id, social.id);
        return true;
      },
    }, secret), { kind: 'renewed' });
  });
});
