// Cópia do nó "Normalizar webhook formulário" do workflow n8n 2oBN6Bnc1e7BYvM4
// (versão publicada 3aeb0377-b8dc-4b44-8458-0439e664d73e, lida em 02/12/2026).
// Usada só pelo teste de contrato (src/backend/support/outbox-n8n-contract.test.ts).
// Se o nó mudar no n8n, atualizar esta cópia e rodar o teste.
const mailboxPattern = /^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/;

function clean(value, max = 500) {
  return String(value ?? '').trim().slice(0, max);
}

function address(value) {
  const candidate = clean(value, 320).toLowerCase();
  return mailboxPattern.test(candidate) ? candidate : '';
}

function safeToken(value) {
  return clean(value, 120).replace(/[^A-Za-z0-9_.:-]/g, '-').replace(/^-+|-+$/g, '') || 'sem-id';
}

return $input.all().flatMap(({ json }, index) => {
  const root = json?.body && typeof json.body === 'object' ? json.body : json;
  const envelopeType = clean(root?.eventType ?? root?.type, 80);
  const data = root?.payload && typeof root.payload === 'object'
    ? root.payload
    : (root?.data && typeof root.data === 'object' ? root.data : root);

  const email = address(data.email_cliente ?? data.email ?? data.contact_email ?? data.contactEmail);
  const assunto = clean(data.assunto ?? data.subject, 500);
  const mensagem = clean(data.mensagem ?? data.message ?? data.content, 12000);
  if (!email || !assunto || !mensagem) return [];

  const userId = clean(data.user_id ?? data.userId, 80);
  const authVerified = Boolean(data.auth_verified ?? data.authVerified ?? userId);
  const origemRaw = clean(data.origem ?? data.source, 40).toLowerCase();
  let origem = 'form_public';
  if (origemRaw === 'panel_reply' || envelopeType === 'support.customer_replied' || envelopeType === 'support.ticket_reopened') {
    origem = 'panel_reply';
  } else if (origemRaw === 'form_auth' || authVerified) {
    origem = 'form_auth';
  }

  const ticketUuid = clean(data.ticket_id ?? data.ticketId ?? root?.ticketId, 80);
  const ticketNumber = clean(data.ticket_number ?? data.ticketNumber, 40);
  const rawEventId = clean(data.event_id ?? data.eventId ?? root?.eventId ?? root?.id ?? ticketUuid, 120);
  const safeId = safeToken(rawEventId || `${Date.now()}-${index}`);
  const modoTeste = Boolean(data.modo_teste ?? data.modoTeste ?? root?.modo_teste) || email.endsWith('.invalid');
  const sentAt = Date.parse(data.ocorrido_em ?? data.occurredAt ?? root?.occurredAt ?? '');

  const payload = {
    versao: 1,
    origem,
    event_id: `form:nm:${safeId}`,
    delivery_key: `form.nm.${safeId}`,
    email_cliente: email,
    caixa_suporte: 'suporte@nomemagnetico.com.br',
    dominio_destino: 'nomemagnetico.com.br',
    aliases_destino: ['suporte@nomemagnetico.com.br'],
    revisao_destino: false,
    assunto,
    mensagem,
    rfc_message_id: `<${safeId}@form.nomemagnetico.com.br>`,
    auth_verified: authVerified,
  };
  if (userId) payload.user_id = userId;
  if (envelopeType) payload.evento_origem = envelopeType;
  if (ticketUuid) payload.ticket_uuid = ticketUuid;
  if (ticketNumber) payload.ticket_number = ticketNumber;
  if (Number.isFinite(sentAt)) payload.ocorrido_em = new Date(sentAt).toISOString();
  if (modoTeste) payload.modo_teste = true;

  return [{ json: payload, pairedItem: { item: index } }];
});
