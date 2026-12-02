import React, { useCallback, useEffect, useState } from 'react';
import {
  supportChannelLabel,
  supportDate,
  supportStatusLabel,
  type SupportCustomerTicketDetail,
  type SupportPublicMessage,
  type SupportTicketSummary,
} from '../../../shared/support-tickets';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface CustomerTicketHistoryProps {
  initialTickets: SupportTicketSummary[] | null;
  initialHasNext: boolean;
  initialPage: number;
  replyEnabled: boolean;
}

function createClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-000000000000'.replace(/[0]/g, () =>
    Math.floor(Math.random() * 16).toString(16),
  );
}

function statusBadgeVariant(status: string): 'gold' | 'success' | 'spiritual' | 'neutral' {
  if (status === 'open') return 'gold';
  if (status === 'in_progress') return 'spiritual';
  if (status === 'resolved') return 'success';
  return 'neutral';
}

function mergeOlderMessages(
  older: SupportPublicMessage[],
  current: SupportPublicMessage[],
): SupportPublicMessage[] {
  const seen = new Set(older.map((m) => m.id));
  return [...older, ...current.filter((m) => !seen.has(m.id))];
}

export function CustomerTicketHistory({
  initialTickets,
  initialHasNext,
  initialPage,
  replyEnabled: initialReplyEnabled,
}: CustomerTicketHistoryProps) {
  const [tickets, setTickets] = useState<SupportTicketSummary[] | null>(initialTickets);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportCustomerTicketDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [clientRequestId, setClientRequestId] = useState<string>(() => createClientRequestId());
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replySuccess, setReplySuccess] = useState<string | null>(null);

  const loadTicketDetail = useCallback(async (ticketId: string) => {
    setLoadingDetail(true);
    setDetailError(null);
    setReplyError(null);
    setReplySuccess(null);

    try {
      const res = await fetch(`/api/support/tickets/${encodeURIComponent(ticketId)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setDetailError(body.error ?? 'Não foi possível carregar este chamado agora.');
        setDetail(null);
        return;
      }
      const data = await res.json();
      setDetail(data.ticket as SupportCustomerTicketDetail);
    } catch {
      setDetailError('Erro de conexão ao carregar o chamado. Tente novamente.');
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  // DEV-366: chamado criado pelo formulário acima entra no topo da lista sem recarregar a página.
  useEffect(() => {
    function onCreated(event: Event) {
      const detail = (event as CustomEvent<{ id?: string; ticket_number?: string | null; subject?: string }>).detail;
      if (!detail?.id) return;
      const created: SupportTicketSummary = {
        id: detail.id,
        ticket_number: detail.ticket_number ?? null,
        subject: detail.subject ?? '',
        status: 'open',
        created_at: new Date().toISOString(),
      };
      setTickets((prev) => [created, ...(prev ?? []).filter((t) => t.id !== created.id)]);
    }
    window.addEventListener('nm-support-ticket-created', onCreated);
    return () => window.removeEventListener('nm-support-ticket-created', onCreated);
  }, []);

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.search);
    const preselect = hashParams.get('chamado');
    if (preselect && tickets?.some((t) => t.id === preselect)) {
      setSelectedId(preselect);
      void loadTicketDetail(preselect);
    }
  }, [tickets, loadTicketDetail]);

  function handleSelectTicket(ticketId: string) {
    if (selectedId === ticketId) {
      setSelectedId(null);
      setDetail(null);
      setDetailError(null);
      setReplyError(null);
      setReplySuccess(null);
      return;
    }
    setSelectedId(ticketId);
    setReplyText('');
    setClientRequestId(createClientRequestId());
    void loadTicketDetail(ticketId);
  }

  async function handleLoadOlder() {
    if (!detail || !detail.nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    setDetailError(null);

    try {
      const url = `/api/support/tickets/${encodeURIComponent(detail.id)}?cursor=${encodeURIComponent(detail.nextCursor)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setDetailError(body.error ?? 'Não foi possível carregar mensagens anteriores.');
        return;
      }
      const data = await res.json();
      const olderTicket = data.ticket as SupportCustomerTicketDetail;
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              messages: mergeOlderMessages(olderTicket.messages, prev.messages),
              hasOlderMessages: olderTicket.hasOlderMessages,
              nextCursor: olderTicket.nextCursor,
            }
          : olderTicket,
      );
    } catch {
      setDetailError('Erro de conexão ao carregar mensagens anteriores.');
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleReplySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || sendingReply) return;

    const trimmed = replyText.trim();
    if (trimmed.length < 2) {
      setReplyError('Escreva ao menos 2 caracteres para enviar sua resposta.');
      return;
    }

    setSendingReply(true);
    setReplyError(null);
    setReplySuccess(null);

    try {
      const res = await fetch(`/api/support/tickets/${encodeURIComponent(detail.id)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: trimmed,
          clientRequestId,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setReplyError(data.error ?? 'Não foi possível enviar sua resposta. Seu texto foi mantido.');
        return;
      }

      const savedMessage = data.message as SupportPublicMessage;
      const nextStatus = typeof data.ticketStatus === 'string' ? data.ticketStatus : detail.status;
      const reopened = Boolean(data.reopened);

      setDetail((prev) => {
        if (!prev) return prev;
        const exists = prev.messages.some((m) => m.id === savedMessage.id);
        return {
          ...prev,
          status: nextStatus,
          last_message_at: savedMessage.created_at,
          updated_at: savedMessage.created_at,
          messages: exists ? prev.messages : [...prev.messages, savedMessage],
        };
      });

      setTickets((prev) =>
        prev
          ? prev.map((t) => (t.id === detail.id ? { ...t, status: nextStatus } : t))
          : prev,
      );

      setReplyText('');
      setClientRequestId(createClientRequestId());
      setReplySuccess(
        reopened
          ? 'Chamado reaberto e resposta enviada com sucesso.'
          : 'Resposta enviada e adicionada ao histórico do chamado.',
      );
    } catch {
      setReplyError('Falha de conexão ao enviar sua resposta. Seu texto foi mantido para tentar novamente.');
    } finally {
      setSendingReply(false);
    }
  }

  const canReply = detail ? detail.replyEnabled : initialReplyEnabled;
  const isClosedOrResolved = detail?.status === 'closed' || detail?.status === 'resolved';

  return (
    <section
      id="historico"
      aria-labelledby="historico-titulo"
      className="bg-white/[0.04] rounded-2xl p-6 md:p-7 ring-1 ring-[#d4af37]/15"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="historico-titulo" className="font-cinzel text-lg font-bold text-[#e5e2e1]">
            Meus chamados
          </h2>
          <p className="mt-1 text-xs text-[#e5e2e1]/65">
            Acompanhe suas conversas por formulário, e-mail e painel no mesmo histórico.
          </p>
        </div>
      </div>

      {tickets === null && (
        <p className="mt-4 text-sm text-[#e5e2e1]/75" role="status">
          Não foi possível carregar o histórico agora.
        </p>
      )}

      {tickets && tickets.length === 0 && (
        <p className="mt-4 text-sm text-[#e5e2e1]/70" role="status">
          Nenhum chamado nesta página.
        </p>
      )}

      {tickets && tickets.length > 0 && (
        <>
          <ul className="mt-4 space-y-2.5">
            {tickets.map((ticket) => {
              const isSelected = selectedId === ticket.id;
              const panelId = `ticket-detail-${ticket.id}`;

              return (
                <li
                  key={ticket.id}
                  className={`rounded-2xl transition-colors ${
                    isSelected
                      ? 'bg-[#1c1b20] ring-1 ring-[#d7c6ff]/40'
                      : 'bg-white/[0.03] hover:bg-white/[0.06]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectTicket(ticket.id)}
                    aria-expanded={isSelected}
                    aria-controls={panelId}
                    className="w-full min-h-11 px-4 py-3.5 text-left rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d7c6ff] flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold text-[#e5e2e1]">
                        {ticket.subject}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#e5e2e1]/70">
                        {ticket.ticket_number && (
                          <span className="font-mono text-[#f2ca50]">{ticket.ticket_number}</span>
                        )}
                        <time dateTime={ticket.created_at}>{supportDate(ticket.created_at)}</time>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                      <Badge variant={statusBadgeVariant(ticket.status)}>
                        {supportStatusLabel(ticket.status)}
                      </Badge>
                      <span className="text-xs font-medium text-[#d4af37]">
                        {isSelected ? 'Ocultar' : 'Abrir'}
                      </span>
                    </div>
                  </button>

                  {isSelected && (
                    <div id={panelId} className="px-4 pb-5 pt-2 space-y-4">
                      {loadingDetail && (
                        <p className="text-sm text-[#e5e2e1]/75 py-3" role="status">
                          Carregando histórico do chamado...
                        </p>
                      )}

                      {detailError && (
                        <div
                          role="alert"
                          className="rounded-2xl bg-red-500/10 p-4 text-sm text-red-300 flex flex-wrap items-center justify-between gap-3"
                        >
                          <span>{detailError}</span>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            pill
                            onClick={() => void loadTicketDetail(ticket.id)}
                            className="min-h-11"
                          >
                            Tentar novamente
                          </Button>
                        </div>
                      )}

                      {!loadingDetail && detail && detail.id === ticket.id && (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#e5e2e1]/70 bg-black/25 rounded-2xl px-4 py-3">
                            <span>
                              Chamado{' '}
                              <strong className="text-[#f2ca50]">
                                {detail.ticket_number ?? 'em registro'}
                              </strong>{' '}
                              · {supportStatusLabel(detail.status)}
                            </span>
                            <span>
                              Última atualização:{' '}
                              <time dateTime={detail.last_message_at}>
                                {supportDate(detail.last_message_at)}
                              </time>
                            </span>
                          </div>

                          {detail.hasOlderMessages && detail.nextCursor && (
                            <div className="flex justify-center">
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary-gold"
                                pill
                                loading={loadingOlder}
                                disabled={loadingOlder}
                                onClick={() => void handleLoadOlder()}
                                className="min-h-11"
                              >
                                {loadingOlder
                                  ? 'Carregando mensagens...'
                                  : 'Carregar mensagens anteriores'}
                              </Button>
                            </div>
                          )}

                          {detail.messages.length === 0 ? (
                            <p className="text-sm text-[#e5e2e1]/70 py-2">
                              Nenhuma mensagem pública registrada neste chamado.
                            </p>
                          ) : (
                            <ol className="space-y-3" aria-label="Mensagens do chamado">
                              {detail.messages.map((msg) => {
                                const isTeam = msg.sender_type === 'team';
                                return (
                                  <li
                                    key={msg.id}
                                    className={`rounded-2xl p-4 ${
                                      isTeam
                                        ? 'bg-[#d7c6ff]/10 ring-1 ring-[#bea5ff]/25'
                                        : 'bg-[#f2ca50]/10 ring-1 ring-[#d4af37]/25'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                                      <div className="flex items-center gap-2">
                                        <span
                                          className={`font-semibold ${
                                            isTeam ? 'text-[#d7c6ff]' : 'text-[#f2ca50]'
                                          }`}
                                        >
                                          {isTeam ? 'Equipe Nome Magnético' : 'Você'}
                                        </span>
                                        <span className="rounded-full bg-black/30 px-2.5 py-0.5 text-[11px] text-[#e5e2e1]/75">
                                          {supportChannelLabel(msg.channel)}
                                        </span>
                                      </div>
                                      <time
                                        dateTime={msg.created_at}
                                        className="text-[#e5e2e1]/65"
                                      >
                                        {supportDate(msg.created_at)}
                                      </time>
                                    </div>
                                    <p className="text-sm leading-relaxed text-[#e5e2e1] whitespace-pre-wrap break-words">
                                      {msg.content}
                                    </p>
                                  </li>
                                );
                              })}
                            </ol>
                          )}

                          {!canReply ? (
                            <div className="rounded-2xl bg-white/[0.04] p-4 text-xs text-[#e5e2e1]/80 leading-relaxed">
                              O envio de respostas pelo painel está temporariamente pausado. Para
                              responder a este chamado, envie um e-mail para{' '}
                              <a
                                href="mailto:suporte@nomemagnetico.com.br"
                                className="text-[#f2ca50] hover:underline"
                              >
                                suporte@nomemagnetico.com.br
                              </a>
                              .
                            </div>
                          ) : (
                            <form onSubmit={handleReplySubmit} className="space-y-3 pt-2">
                              {isClosedOrResolved && (
                                <p className="text-xs text-[#d7c6ff] bg-[#d7c6ff]/10 rounded-2xl px-4 py-3">
                                  Este chamado está {supportStatusLabel(detail.status).toLowerCase()}.
                                  Ao enviar uma resposta abaixo, o mesmo chamado será reaberto com
                                  todo o histórico preservado.
                                </p>
                              )}

                              <div>
                                <label
                                  htmlFor={`reply-input-${detail.id}`}
                                  className="block text-xs font-medium text-[#f2ca50] mb-1.5"
                                >
                                  Responder neste chamado
                                </label>
                                <textarea
                                  id={`reply-input-${detail.id}`}
                                  value={replyText}
                                  onChange={(e) => setReplyText(e.target.value)}
                                  placeholder="Escreva sua mensagem para continuar o atendimento..."
                                  rows={3}
                                  maxLength={5000}
                                  disabled={sendingReply}
                                  className="w-full rounded-2xl bg-[#131313] px-4 py-3 text-sm text-[#e5e2e1] placeholder-[#e5e2e1]/40 ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-[#d7c6ff] resize-y"
                                />
                                <div className="mt-1 flex items-center justify-between text-[11px] text-[#e5e2e1]/55">
                                  <span>Sem necessidade de abrir novo chamado.</span>
                                  <span>{replyText.trim().length}/5000</span>
                                </div>
                              </div>

                              {replyError && (
                                <p
                                  role="alert"
                                  className="rounded-2xl bg-red-500/10 px-4 py-3 text-xs text-red-300"
                                >
                                  {replyError}
                                </p>
                              )}

                              {replySuccess && (
                                <p
                                  role="status"
                                  className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300"
                                >
                                  {replySuccess}
                                </p>
                              )}

                              <div className="flex justify-end">
                                <Button
                                  type="submit"
                                  pill
                                  loading={sendingReply}
                                  disabled={sendingReply || replyText.trim().length < 2}
                                  className="min-h-11 px-6"
                                >
                                  {sendingReply
                                    ? 'Enviando...'
                                    : isClosedOrResolved
                                      ? 'Reabrir e enviar resposta'
                                      : 'Enviar resposta'}
                                </Button>
                              </div>
                            </form>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {(initialPage > 1 || initialHasNext) && (
            <nav aria-label="Páginas do histórico" className="mt-4 flex flex-wrap gap-4 text-sm text-[#f2ca50]">
              {initialPage > 1 && (
                <a
                  className="inline-flex min-h-11 items-center rounded-full px-3 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d7c6ff]"
                  href={`?historico=${initialPage - 1}#historico`}
                >
                  Anterior
                </a>
              )}
              {initialHasNext && (
                <a
                  className="inline-flex min-h-11 items-center rounded-full px-3 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d7c6ff]"
                  href={`?historico=${initialPage + 1}#historico`}
                >
                  Próxima
                </a>
              )}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
