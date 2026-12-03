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
}: CustomerTicketHistoryProps) {
  const [tickets, setTickets] = useState<SupportTicketSummary[] | null>(initialTickets);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportCustomerTicketDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadTicketDetail = useCallback(async (ticketId: string) => {
    setLoadingDetail(true);
    setDetailError(null);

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
      return;
    }
    setSelectedId(ticketId);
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
            Acompanhe seu chamado aqui. A equipe responderá por e-mail.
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
