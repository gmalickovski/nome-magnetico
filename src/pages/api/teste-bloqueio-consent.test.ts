import assert from 'node:assert/strict';
import { it, mock } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import type { POST as POSTType } from './teste-bloqueio';

const added: Record<string, unknown>[] = [];
const emitted: { event: string; payload: Record<string, unknown> }[] = [];
let completions = 0;
mock.module('../../backend/db/supabase', { namedExports: {
  supabase: {
    from(table: string) {
      assert.equal(table, 'free_analyses_leads');
      return {
        insert(row: Record<string, unknown>) {
          added.push(row);
          return { select: () => ({ single: async () => ({ data: { id: 'fixture-lead' }, error: null }) }) };
        },
        update(row: Record<string, unknown>) {
          return { eq: async () => { if (row.status === 'complete') completions++; return { error: null }; } };
        },
      };
    },
    storage: { from: () => ({ upload: async () => ({ error: null }) }) },
  },
} });
mock.module('../../backend/public-free-analysis/preflight', { namedExports: {
  async runFreeAnalysisPreflight(request: Request) {
    const body = await request.json();
    return { ok: true, marketingEmail: 'fixture+teste@example.invalid', dedupEmail: 'fixture@example.invalid', nome_completo: 'Ana Vale', data_nascimento: '20/07/1990', ipHash: 'fixture', ...body };
  },
} });
mock.module('../../backend/public-free-analysis/rate-limit', { namedExports: { recordPublicFreeAnalysisIpHit: async () => {} } });
mock.module('../../backend/security/signedDownloadUrl', { namedExports: { signDownloadPdfPath: () => '/api/download-pdf?id=fixture-lead&sig=synthetic' } });
mock.module('../../backend/public-free-analysis/generate-free-lead-pdf', { namedExports: {
  buildFreeLeadAnalysisRecord: () => ({ record: {}, scoreLegado: 70, score: 70, avaliacaoV3: { score_v3: 70, nivel: { codigo: 'fixture', rotulo: 'Fixture' }, marcaDaData: [] } }),
  renderFreeLeadPdfBase64: async () => Buffer.from('%PDF-synthetic').toString('base64'),
} });
mock.module('../../backend/notifications/notify', { namedExports: {
  async notify(event: string, payload: Record<string, unknown>) { emitted.push({ event, payload }); return true; },
} });
const { POST } = await import('./teste-bloqueio');

it('persiste o aceite ao inserir o lead e não mistura marketing com a entrega do PDF', async () => {
  for (const [index, consent] of [true, false, undefined].entries()) {
    const attribution = consent === true
      ? { utm_source: 'search-test', utm_medium: 'organic-test', utm_campaign: 'fixture-only' }
      : { utm_source: null, utm_medium: null, utm_campaign: null };
    added.length = 0;
    emitted.length = 0;
    const response = await POST({
      request: new Request('http://127.0.0.1/api/teste-bloqueio', { method: 'POST', body: JSON.stringify({ opt_in: consent, ...attribution }) }),
      clientAddress: '127.0.0.1',
    } as Parameters<typeof POSTType>[0]);
    assert.equal(response.status, 200);
    for (let i = 0; i < 50 && completions <= index; i++) await setTimeout(10);
    assert.equal(completions, index + 1);
    assert.equal(added.length, 1);
    const row = added[0]!;
    assert.equal(row.opt_in, consent === true);
    assert.equal(row.opt_in_origem, 'analise_gratuita_publica');
    assert.equal(row.opt_in_versao, 'analise-gratuita-email-v1');
    for (const k of Object.keys(attribution) as Array<keyof typeof attribution>) assert.equal(row[k], attribution[k]);
    assert.equal(emitted.filter(e => e.event === 'free_analysis.requested').length, 1);
    const marketing = emitted.filter(e => e.event === 'marketing.free_analysis_completed');
    if (consent === true) {
      assert.equal(marketing.length, 1);
      assert.ok(row.opt_in_data);
      assert.equal(marketing[0]!.payload.opt_in_data, row.opt_in_data);
      for (const k of Object.keys(attribution) as Array<keyof typeof attribution>) assert.equal(marketing[0]!.payload[k], row[k]);
    } else {
      assert.equal(marketing.length, 0);
      assert.equal(row.opt_in_data, null);
    }
  }
});
