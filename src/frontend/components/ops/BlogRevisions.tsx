import { useCallback, useEffect, useState } from 'react';

type Revision = {
  id: string;
  version: number;
  submitted_at: string;
  submitted_by: string;
  blog_revision_approvals: { approved_at: string; approved_by: string } | null;
};
const endpoint = '/api/ops/blog/revisions';
const date = (value: string) => new Date(value).toLocaleString('pt-BR');

export function BlogRevisions({
  post,
  expected,
}: {
  post: string;
  expected: string;
}) {
  const [history, setHistory] = useState<Revision[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      const res = await fetch(endpoint + '?post=' + post, { signal });
      if (!res.ok) throw new Error('Histórico indisponível.');
      const result: { revisions: Revision[] } = await res.json();
      if (!signal?.aborted) setHistory(result.revisions);
      return result.revisions;
    },
    [post],
  );
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () =>
      load(controller.signal).catch(() => {
        if (!controller.signal.aborted) setMessage('Histórico indisponível.');
      });
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      window.removeEventListener('focus', refresh);
    };
  }, [load]);
  async function submit() {
    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', post, expected }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      const revisions = await load();
      const submitted = revisions.find((r) => r.id === result.revision);
      setMessage(
        submitted?.blog_revision_approvals
          ? 'Esta versão já foi aprovada.'
          : 'Versão salva enviada para revisão.',
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Falha ao enviar revisão.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Revisões do rascunho</h2>
      <button
        type="button"
        disabled={busy}
        onClick={submit}
        className="min-h-11 rounded-lg border border-white/30 px-4 py-2"
      >
        Enviar versão salva para revisão
      </button>
      <p aria-live="polite">{message}</p>
      <ul className="space-y-3">
        {history.map((r) => (
          <li key={r.id} className="break-words">
            <a
              href={`/blog/${post}/previa?revisao=${r.id}`}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              Examinar versão {r.version}
            </a>
            <p>
              Enviada em {date(r.submitted_at)} · {r.submitted_by}
            </p>
            {r.blog_revision_approvals && (
              <p>
                Esta versão foi aprovada em{' '}
                {date(r.blog_revision_approvals.approved_at)} ·{' '}
                {r.blog_revision_approvals.approved_by}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

type Pending = {
  post_id: string;
  revision_id: string;
  version: number;
  title: string;
};

export function BlogReviewQueue() {
  const [pending, setPending] = useState<Pending[] | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    try {
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error();
      setPending((await response.json()).pending);
      setMessage('');
    } catch {
      setMessage('Fila de revisão indisponível.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-2">
      <button
        type="button"
        className="min-h-11 rounded-lg border border-white/30 px-4 py-2"
        disabled={busy}
        onClick={refresh}
      >
        {pending ? 'Atualizar fila de revisão' : 'Ver fila de revisão'}
      </button>
      <p aria-live="polite">
        {message ||
          (pending?.length === 0 ? 'Nenhuma versão aguardando aprovação.' : '')}
      </p>
      {pending && (
        <ul className="space-y-2">
          {pending.map((r) => (
            <li key={r.revision_id}>
              <a
                className="underline"
                href={`/blog/${r.post_id}/previa?revisao=${r.revision_id}`}
                target="_blank"
                rel="noreferrer"
              >
                {r.title} · versão {r.version}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
