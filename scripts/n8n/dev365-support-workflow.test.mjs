import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  handleWebhookRequest,
  isRecipientAllowedForTest,
  loadAndValidateTestConfig,
  pollGmailBatch,
  processSupportItem,
  sendApprovedTeamReply,
} from './dev365-support-workflow.mjs';

function makeValidEnv(overrides = {}) {
  return {
    NM_TESTE_BASE_URL: 'https://teste.nomemagnetico.local',
    NM_TESTE_SUPABASE_URL: 'https://kbqrkkltjvmxomrgsrbc.supabase.co',
    NM_TESTE_SUPPORT_MAILBOX: 'suporte-teste@example.com',
    NM_TESTE_SUPPORT_SENDER_ALIAS: 'suporte-teste@example.com',
    NM_TESTE_ALLOWED_RECIPIENTS: 'ana.ficticia@example.com,bruno.ficticio@example.com',
    NM_TESTE_NOTION_TICKETS_DB_ID: '11111111-1111-4111-8111-111111111111',
    NM_TESTE_NOTION_CONTACTS_DB_ID: '22222222-2222-4222-8222-222222222222',
    NM_TESTE_SLACK_CHANNEL_ID: 'C0TESTESUP',
    NM_TESTE_SLACK_ONCALL_MENTION: '<@U0TESTE>',
    NM_TESTE_GMAIL_LABEL: 'Nome Magnético/Suporte Teste',
    NM_SUPPORT_INTERNAL_SECRET: 'segredo-teste-workflow',
    ...overrides,
  };
}

function createHarness() {
  const ledger = new Map();
  const tickets = new Map();
  const messages = [];
  const slackPosts = [];
  const gmailSends = [];
  const gmailDrafts = [];
  const notionCreates = [];
  const notionUpdates = [];
  let seq = 1;

  const ingest = {
    async claimEffect({ effectKey, ticketId, effectType, destination }) {
      const existing = ledger.get(effectKey);
      if (!existing) {
        ledger.set(effectKey, { effectKey, ticketId, effectType, destination, status: 'pending', providerRef: null });
        return { claimed: true, effectKey, attempts: 1 };
      }
      if (existing.status === 'sent') {
        return { claimed: false, effectKey, reason: 'already_sent', providerRef: existing.providerRef };
      }
      if (existing.status === 'uncertain') {
        return { claimed: false, effectKey, reason: 'needs_reconciliation', providerRef: existing.providerRef };
      }
      if (existing.status === 'failed') {
        existing.status = 'pending';
        return { claimed: true, effectKey, attempts: 2 };
      }
      return { claimed: false, effectKey, reason: 'in_flight', providerRef: null };
    },
    async completeEffect({ effectKey, status, providerRef, destination }) {
      const row = ledger.get(effectKey) ?? { effectKey };
      row.status = status;
      if (providerRef !== undefined) row.providerRef = providerRef;
      if (destination !== undefined) row.destination = destination;
      ledger.set(effectKey, row);
    },
    async reconcileEffect({ effectKey, confirmedSent, providerRef }) {
      const row = ledger.get(effectKey);
      const next = confirmedSent ? 'sent' : 'failed';
      if (row) {
        row.status = next;
        if (providerRef !== undefined) row.providerRef = providerRef;
      }
      return { status: next, providerRef: providerRef ?? null };
    },
    async createFromEmail(input) {
      const ticketId = `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
      const ticketNumber = `TKT-T${String(seq).padStart(3, '0')}`;
      seq += 1;
      tickets.set(ticketId, {
        ticketId,
        ticketNumber,
        status: 'open',
        contactEmail: input.contactEmail,
        contactName: input.contactName,
        gmailMailbox: input.mailbox,
        gmailThreadId: input.gmailThreadId,
        gmailMessageId: input.gmailMessageId,
        mimeMessageId: input.mimeMessageId,
        notionPageId: null,
        slackThreadTs: null,
        slackChannelId: null,
      });
      messages.push({ ticketId, senderType: 'customer', channel: 'email', content: input.content });
      return { action: 'created', ticketId, ticketNumber, messageId: `msg-${seq}` };
    },
    async correlateEmailReply(input) {
      const found = [...tickets.values()].find(
        (t) => t.gmailMailbox === input.mailbox && t.gmailThreadId === input.gmailThreadId,
      );
      if (!found) return { action: 'unmatched' };
      if (found.contactEmail !== input.senderEmail.toLowerCase()) {
        return { action: 'review_ambiguous', reason: 'unexpected_sender', ticketId: found.ticketId };
      }
      const reopened = found.status === 'closed' || found.status === 'resolved';
      if (reopened) found.status = 'open';
      messages.push({ ticketId: found.ticketId, senderType: 'customer', channel: 'email', content: input.content });
      return {
        action: reopened ? 'reopened' : 'appended',
        ticketId: found.ticketId,
        ticketNumber: found.ticketNumber,
        messageId: `msg-${++seq}`,
        reopened,
        notionPageId: found.notionPageId,
        slackThreadTs: found.slackThreadTs,
        slackChannelId: found.slackChannelId,
      };
    },
    async recordTeamReply(input) {
      messages.push({
        ticketId: input.ticketId,
        senderType: 'team',
        channel: input.channel,
        content: input.content,
        gmailThreadId: input.gmailThreadId,
      });
      return { action: 'recorded', ticketId: input.ticketId, messageId: `msg-${++seq}` };
    },
    async linkProviders(patch) {
      const t = tickets.get(patch.ticketId);
      if (t) Object.assign(t, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
    },
    async getTicketRefs(ticketId) {
      return tickets.get(ticketId) ?? null;
    },
  };

  const providers = {
    ingest,
    notion: {
      async ensureContact() { return 'contact-teste-1'; },
      async createTicket(input) {
        const pageId = `notion-page-${notionCreates.length + 1}`;
        notionCreates.push({ ...input, pageId });
        return { pageId };
      },
      async commentAndReopen(input) {
        notionUpdates.push(input);
      },
      async updateClassification(input) {
        notionUpdates.push(input);
      },
    },
    slack: {
      async postMessage(input) {
        const ts = `1700000000.${String(slackPosts.length + 1).padStart(4, '0')}`;
        slackPosts.push({ ...input, ts });
        return { ts };
      },
    },
    gmail: {
      async sendMessage(input) {
        const id = `gm-sent-${gmailSends.length + 1}`;
        const threadId = input.threadId || `th-new-${gmailSends.length + 1}`;
        gmailSends.push({ ...input, id, threadId });
        return { id, threadId };
      },
      async createDraft(input) {
        const id = `gm-draft-${gmailDrafts.length + 1}`;
        gmailDrafts.push({ ...input, id });
        return { id };
      },
    },
    faq: {
      async listActive() {
        return [{ slug: 'acesso', answer_markdown: 'Como acessar' }];
      },
    },
    ai: {
      async classifyAndDraft() {
        return { priority: 'P1', category: 'pagamento', summary: 'Acesso pago', draftText: 'Olá! Vamos verificar.' };
      },
    },
  };

  return { ledger, tickets, messages, slackPosts, gmailSends, gmailDrafts, notionCreates, notionUpdates, providers };
}

describe('DEV-365 Workflow n8n isolado — pontos 1, 2, 4, 5 e 6', () => {
  it('Ponto 1: bloqueia configuração ausente, destinos reais de produção e mantém confirmação desligada por padrão', () => {
    const valid = loadAndValidateTestConfig(makeValidEnv());
    assert.equal(valid.autoConfirmEnabled, false);
    assert.equal(isRecipientAllowedForTest('ana.ficticia@example.com', valid), true);
    assert.equal(isRecipientAllowedForTest('contato@nomemagnetico.com.br', valid), false);
    assert.equal(isRecipientAllowedForTest('suporte-teste@example.com', valid), false);

    assert.throws(() => loadAndValidateTestConfig(makeValidEnv({ NM_TESTE_SLACK_CHANNEL_ID: '' })), /config_missing/);
    assert.throws(() => loadAndValidateTestConfig(makeValidEnv({ NM_TESTE_SUPABASE_URL: 'https://bhxneaeuhybtucmbmpvg.supabase.co' })), /config_forbidden_prod/);
    assert.throws(() => loadAndValidateTestConfig(makeValidEnv({ NM_TESTE_NOTION_TICKETS_DB_ID: 'e8f3eb07-d850-4559-a652-c226b8ca9b34' })), /config_forbidden_prod/);
    assert.throws(() => loadAndValidateTestConfig(makeValidEnv({ NM_TESTE_SLACK_CHANNEL_ID: 'C0CBVMKAYQ2' })), /config_forbidden_prod/);
    assert.throws(() => loadAndValidateTestConfig(makeValidEnv({ NM_TESTE_BASE_URL: 'https://app.nomemagnetico.com.br' })), /config_forbidden_prod/);

    const wfRaw = fs.readFileSync(
      path.resolve('docs/n8n/dev-365/mlk-sup-triagem-nm-v2-teste.json'),
      'utf8',
    );
    const wf = JSON.parse(wfRaw);
    assert.equal(wf.active, false);
    assert.equal(wfRaw.includes('.first()'), false);
    assert.equal(wfRaw.includes('|| \'https://'), false);
  });

  it('Ponto 2: webhook valida auth/body, persiste aceite antes de 200 e aceita repetição idempotente', async () => {
    const cfg = loadAndValidateTestConfig(makeValidEnv());
    const { providers } = createHarness();
    const ticketId = '11111111-1111-4111-8111-111111111111';

    assert.equal(
      (await handleWebhookRequest({ headers: {}, body: {} }, cfg, providers.ingest)).status,
      401,
    );
    assert.equal(
      (await handleWebhookRequest(
        { headers: { 'x-internal-secret': cfg.internalSecret }, body: { eventVersion: 2 } },
        cfg,
        providers.ingest,
      )).status,
      400,
    );

    const validReq = {
      headers: { 'x-internal-secret': cfg.internalSecret },
      body: {
        eventVersion: 1,
        eventId: `ticket_created:${ticketId}`,
        eventType: 'support.ticket_created',
        ticketId,
        data: { subject: 'Ajuda', contactEmail: 'ana.ficticia@example.com', content: 'Oi' },
      },
    };
    const res1 = await handleWebhookRequest(validReq, cfg, providers.ingest);
    assert.equal(res1.status, 200);
    assert.equal(res1.body.accepted, true);

    // Repetição já aceita responde 200 sem erro
    const res2 = await handleWebhookRequest(validReq, cfg, providers.ingest);
    assert.equal(res2.status, 200);

    // Falha ao persistir aceite não retorna 2xx
    const failingIngest = {
      ...providers.ingest,
      async claimEffect() { throw new Error('db_down'); },
    };
    const resErr = await handleWebhookRequest(validReq, cfg, failingIngest);
    assert.equal(resErr.status, 500);
  });

  it('Ponto 4: pagina >50 mensagens via nextPageToken, isola dois destinatários e retoma após falha no 2º item', async () => {
    const cfg = loadAndValidateTestConfig(makeValidEnv());
    const allMessages = [];
    for (let i = 1; i <= 65; i += 1) {
      const recipient = i % 2 === 0 ? 'bruno.ficticio@example.com' : 'ana.ficticia@example.com';
      allMessages.push({
        id: `gm-${i}`,
        threadId: `th-${i}`,
        internalDate: String(1700000000000 + i * 1000),
        snippet: `Mensagem ${i}`,
        payload: {
          headers: [
            { name: 'From', value: recipient },
            { name: 'To', value: cfg.mailbox },
            { name: 'Subject', value: `Assunto ${i}` },
          ],
        },
      });
    }

    const gmailApi = {
      async listMessages({ pageToken }) {
        const start = pageToken ? Number(pageToken) : 0;
        const slice = allMessages.slice(start, start + 25).map((m) => ({ id: m.id }));
        const nextPageToken = start + 25 < allMessages.length ? String(start + 25) : undefined;
        return { messages: slice, nextPageToken };
      },
      async getMessage(id) {
        return allMessages.find((m) => m.id === id);
      },
    };

    let failSecond = true;
    const processed = [];
    const run1 = await pollGmailBatch(
      { lastGmailEpochSec: 1699999000, processedIds: [] },
      cfg,
      { gmail: gmailApi },
      async (item) => {
        if (failSecond && item.gmailMessageId === 'gm-2') {
          throw new Error('transient_error');
        }
        processed.push({ id: item.gmailMessageId, email: item.contactEmail });
      },
    );

    assert.equal(run1.pagesFetched, 3);
    assert.equal(run1.totalFetched, 65);
    assert.equal(run1.succeededCount, 1);
    assert.equal(run1.failedAtId, 'gm-2');
    assert.deepEqual(run1.nextState.processedIds, ['gm-1']);

    // Retomada sem perder gm-1 nem duplicá-lo
    failSecond = false;
    const run2 = await pollGmailBatch(
      run1.nextState,
      cfg,
      { gmail: gmailApi },
      async (item) => {
        processed.push({ id: item.gmailMessageId, email: item.contactEmail });
      },
    );

    assert.equal(run2.succeededCount, 64);
    assert.equal(run2.failedAtId, null);
    assert.equal(processed.length, 65);
    assert.equal(processed.find((p) => p.id === 'gm-1')?.email, 'ana.ficticia@example.com');
    assert.equal(processed.find((p) => p.id === 'gm-2')?.email, 'bruno.ficticio@example.com');
  });

  it('Pontos 5 e 6: reserva obrigatória, reconciliação uncertain, confirmação ligada/desligada, falha IA/Notion e resposta sem Reference header', async () => {
    const cfgConfirmOn = loadAndValidateTestConfig(makeValidEnv({ NM_SUPPORT_AUTO_CONFIRM_ENABLED: 'true' }));
    const h = createHarness();

    // Chamado vindo do formulário
    const formTicketId = '33333333-3333-4333-8333-333333333333';
    h.tickets.set(formTicketId, {
      ticketId: formTicketId,
      ticketNumber: 'TKT-F01',
      status: 'open',
      contactEmail: 'ana.ficticia@example.com',
      contactName: 'Ana Teste',
      gmailMailbox: null,
      gmailThreadId: null,
      notionPageId: null,
      slackThreadTs: null,
    });

    // Simula resultado uncertain no Slack antes de executar: reconciliação confirma que NÃO foi enviado e permite o claim
    h.ledger.set(`slack_initial:${formTicketId}`, {
      effectKey: `slack_initial:${formTicketId}`,
      ticketId: formTicketId,
      effectType: 'slack_alert',
      status: 'uncertain',
      providerRef: null,
    });
    h.providers.reconcileProvider = async () => ({ confirmedSent: false });

    // Simula falha da IA sem bloquear alerta nem confirmação
    h.providers.ai.classifyAndDraft = async () => { throw new Error('groq_down'); };

    const out = await processSupportItem(
      {
        channelType: 'outbox_event',
        eventId: `ticket_created:${formTicketId}`,
        eventType: 'support.ticket_created',
        ticketId: formTicketId,
        ticketNumber: 'TKT-F01',
        subject: 'Ajuda acesso',
        contactEmail: 'ana.ficticia@example.com',
        contactName: 'Ana Teste',
        content: 'Preciso de ajuda',
        sendOpenConfirmation: true,
      },
      cfgConfirmOn,
      h.providers,
    );

    assert.equal(out.aiFailed, true);
    assert.equal(h.slackPosts.length, 2); // Alerta inicial + update na mesma thread
    assert.equal(h.slackPosts[1].thread_ts, h.slackPosts[0].ts);
    assert.equal(h.gmailSends.length, 1); // Confirmação enviada uma única vez
    assert.ok(h.tickets.get(formTicketId).gmailThreadId);
    assert.ok(h.tickets.get(formTicketId).mimeMessageId);

    // Repetição concorrente/reentrega não envia 2ª confirmação nem 2º alerta inicial
    await processSupportItem(
      {
        channelType: 'outbox_event',
        eventId: `ticket_created:${formTicketId}`,
        eventType: 'support.ticket_created',
        ticketId: formTicketId,
        ticketNumber: 'TKT-F01',
        subject: 'Ajuda acesso',
        contactEmail: 'ana.ficticia@example.com',
        contactName: 'Ana Teste',
        content: 'Preciso de ajuda',
        sendOpenConfirmation: true,
      },
      cfgConfirmOn,
      h.providers,
    );
    assert.equal(h.gmailSends.length, 1);

    // Resposta humana aprovada persiste no histórico e usa mesma thread Gmail
    const teamSent = await sendApprovedTeamReply(
      { ticketId: formTicketId, content: 'Oi Ana, já liberamos seu acesso.' },
      cfgConfirmOn,
      h.providers,
    );
    assert.equal(teamSent.status, 'sent');
    assert.equal(teamSent.gmailThreadId, h.tickets.get(formTicketId).gmailThreadId);
    assert.equal(h.messages.some((m) => m.senderType === 'team' && m.content.includes('liberamos')), true);

    // Resposta do cliente via Gmail SEM cabeçalho In-Reply-To/References correlaciona pela thread vinculada validando remetente
    const replyNoHeaders = await processSupportItem(
      {
        channelType: 'gmail_inbound',
        gmailMessageId: 'gm-reply-no-ref',
        gmailThreadId: h.tickets.get(formTicketId).gmailThreadId,
        mimeMessageId: '<client-reply@example.com>',
        inReplyTo: null,
        referencesHeader: null,
        contactEmail: 'ana.ficticia@example.com',
        subject: 'Re: Ajuda acesso',
        content: 'Obrigada, funcionou!',
        receivedAt: new Date().toISOString(),
      },
      cfgConfirmOn,
      h.providers,
    );
    assert.equal(replyNoHeaders.status, 'processed');
    assert.equal(replyNoHeaders.ticketId, formTicketId);
    assert.equal(h.gmailSends.length, 2); // Apenas 1 confirm + 1 team reply; sem nova confirmação!

    // Remetente inesperado na mesma thread é barrado
    const spoofReply = await processSupportItem(
      {
        channelType: 'gmail_inbound',
        gmailMessageId: 'gm-spoof',
        gmailThreadId: h.tickets.get(formTicketId).gmailThreadId,
        inReplyTo: null,
        referencesHeader: null,
        contactEmail: 'invasor@example.com',
        subject: 'Re: Ajuda acesso',
        content: 'Tentativa externa',
        receivedAt: new Date().toISOString(),
      },
      cfgConfirmOn,
      h.providers,
    );
    assert.equal(spoofReply.status, 'review_ambiguous');
  });
});
