import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildSupportWebhookBody, resolveSupportWebhookContract, type SupportOutboxRow } from './outbox';

/**
 * Contrato com o n8n (DEV-365/366): o corpo que a fila envia precisa passar pelo
 * normalizador real do workflow 2oBN6Bnc1e7BYvM4 (cópia em docs/n8n/dev-365).
 * O normalizador descarta sem e-mail, assunto ou mensagem e o webhook responde 200,
 * então um contrato quebrado sumiria sem erro.
 */
const NORMALIZER = readFileSync(
  new URL('../../../docs/n8n/dev-365/normalizar-webhook-formulario.js', import.meta.url),
  'utf8',
);

function runNormalizer(body: unknown): Array<Record<string, any>> {
  const $input = { all: () => [{ json: { body } }] };
  const fn = new Function('$input', NORMALIZER) as (i: typeof $input) => Array<{ json: Record<string, any> }>;
  return fn($input).map((item) => item.json);
}

function db(store: Record<string, Array<Record<string, unknown>>>): SupabaseClient {
  const from = (table: string) => {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    const b = {
      select: () => b,
      eq(k: string, v: unknown) {
        filters.push((r) => r[k] === v);
        return b;
      },
      order: () => b,
      limit: () => b,
      maybeSingle: async () => ({ data: (store[table] ?? []).find((r) => filters.every((f) => f(r))) ?? null, error: null }),
    };
    return b;
  };
  return { from } as unknown as SupabaseClient;
}

function row(eventType: SupportOutboxRow['event_type'], ticketId: string, data: Record<string, unknown>, messageId: string | null = null): SupportOutboxRow {
  const eventId = `${eventType}:${ticketId}`;
  return {
    id: `o-${ticketId}`,
    event_id: eventId,
    event_version: 1,
    event_type: eventType,
    ticket_id: ticketId,
    message_id: messageId,
    payload: { eventVersion: 1, eventId, eventType, ticketId, messageId, occurredAt: '2026-12-02T12:00:00.000Z', data },
    status: 'processing',
    attempts: 0,
    max_attempts: 5,
    next_retry_at: '2026-12-02T12:00:00.000Z',
    last_error: null,
    sent_at: null,
  };
}

const STORE = {
  support_tickets: [
    { id: '11111111-1111-4111-8111-111111111111', ticket_number: 'TKT-TESTE-001', subject: 'Não recebi o PDF', contact_email: 'ana@exemplo.invalid', user_id: null },
    { id: '22222222-2222-4222-8222-222222222222', ticket_number: 'TKT-TESTE-002', subject: 'Reembolso', contact_email: 'bia@exemplo.invalid', user_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
    { id: '33333333-3333-4333-8333-333333333333', ticket_number: 'TKT-TESTE-003', subject: 'Acesso', contact_email: null, user_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' },
  ],
  support_messages: [
    { id: 'm-3', ticket_id: '33333333-3333-4333-8333-333333333333', sender_type: 'customer', content: 'Ainda sem acesso ao painel.' },
  ],
  profiles: [{ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', email: 'caio@exemplo.invalid' }],
};

describe('contrato da fila de suporte com o normalizador do n8n', () => {
  const cases = [
    {
      nome: 'formulário público',
      row: row('support.ticket_created', '11111111-1111-4111-8111-111111111111', { subject: 'Não recebi o PDF', content: 'O PDF não chegou.' }),
      origem: 'form_public',
      email: 'ana@exemplo.invalid',
      auth: false,
    },
    {
      nome: 'formulário com login',
      row: row('support.ticket_created', '22222222-2222-4222-8222-222222222222', { content: 'Quero o reembolso.' }),
      origem: 'form_auth',
      email: 'bia@exemplo.invalid',
      auth: true,
    },
    {
      nome: 'resposta pelo painel (reconciliação, sem e-mail no envelope)',
      row: row('support.customer_replied', '33333333-3333-4333-8333-333333333333', { channel: 'panel', reconciled: true }, 'm-3'),
      origem: 'panel_reply',
      email: 'caio@exemplo.invalid',
      auth: true,
    },
    {
      nome: 'reabertura pelo painel',
      row: row('support.ticket_reopened', '33333333-3333-4333-8333-333333333333', { channel: 'panel', reopened: true }, 'm-3'),
      origem: 'panel_reply',
      email: 'caio@exemplo.invalid',
      auth: true,
    },
  ];

  for (const c of cases) {
    it(`${c.nome}: o n8n aceita e preserva origem, e-mail e chamado`, async () => {
      process.env.SUPPORT_N8N_TEST_MODE = 'true';
      const contract = await resolveSupportWebhookContract(c.row, db(STORE));
      assert.ok(contract, 'contrato montado');
      const out = runNormalizer(buildSupportWebhookBody(c.row.payload, contract!));
      assert.equal(out.length, 1, 'normalizador não descartou o evento');
      assert.equal(out[0].origem, c.origem);
      assert.equal(out[0].email_cliente, c.email);
      assert.equal(out[0].auth_verified, c.auth);
      assert.equal(out[0].ticket_uuid, c.row.ticket_id);
      assert.ok(out[0].assunto && out[0].mensagem);
      assert.equal(out[0].modo_teste, true);
      assert.equal(out[0].event_id, `form:nm:${c.row.event_id.replace(/[^A-Za-z0-9_.:-]/g, '-')}`);
    });
  }

  it('o corpo antigo, sem o contrato, seria descartado pelo n8n (motivo da mudança)', () => {
    const antigo = row('support.customer_replied', '33333333-3333-4333-8333-333333333333', { channel: 'panel', content: 'Oi' }, 'm-3');
    assert.equal(runNormalizer(antigo.payload).length, 0);
  });
});
