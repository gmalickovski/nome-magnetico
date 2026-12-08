import { BlogRevisions, BlogReviewQueue } from './BlogRevisions';
import { useEffect, useState, type FormEvent } from 'react';

type Summary = {
  id: string;
  title: string;
  slug: string;
  is_published: boolean;
};
type Draft = {
  id?: string;
  updated_at?: string;
  blog_review_token?: string;
  title: string;
  slug: string;
  description: string;
  content_markdown: string;
};
const blank: Draft = {
  title: '',
  slug: '',
  description: '',
  content_markdown: '',
};
const input =
  'w-full rounded-lg border border-white/30 bg-black/30 p-3 text-white';
const button =
  'rounded-lg border border-white/30 px-4 py-2 disabled:opacity-50';

async function api(path = '', options?: RequestInit) {
  const response = await fetch('/api/ops/blog' + path, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Falha na solicitação.');
  return result;
}

export function BlogManager() {
  const [posts, setPosts] = useState<Summary[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  async function load() {
    setPosts((await api()).posts);
  }
  useEffect(() => {
    load().catch((e) => setMessage(e.message));
  }, []);
  async function open(id?: string) {
    if (dirty) return;
    setBusy(true);
    try {
      setDraft(id ? (await api('?id=' + id)).post : { ...blank });
      setDirty(false);
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Erro ao abrir.');
    } finally {
      setBusy(false);
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    try {
      const { post } = await api('', {
        method: draft.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...draft,
          blog_review_token: undefined,
          description: draft.description ?? '',
        }),
      });
      setDraft(post);
      setDirty(false);
      setMessage('Rascunho salvo.');
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally {
      setBusy(false);
    }
  }
  function change(key: keyof typeof blank, value: string) {
    if (draft) setDraft({ ...draft, [key]: value });
    setDirty(true);
    setMessage('');
  }
  const visible = posts.filter(
    (p) =>
      p.title.toLocaleLowerCase().includes(search.toLocaleLowerCase()) &&
      (!filter || filter === (p.is_published ? 'publicado' : 'rascunho')),
  );
  return (
    <section className="space-y-5">
      <button
        className={button}
        disabled={busy || dirty}
        onClick={() => open()}
      >
        Novo rascunho
      </button>
      <BlogReviewQueue />
      <p role="status">{message}</p>
      {draft && (
        <form onSubmit={save}>
          <fieldset
            disabled={busy}
            className="space-y-3 rounded-xl border border-white/20 p-4"
          >
            <legend>{draft.id ? 'Editar rascunho' : 'Criar rascunho'}</legend>
            <label className="block">
              Título
              <input
                className={input}
                required
                minLength={3}
                maxLength={200}
                value={draft.title}
                onChange={(e) => change('title', e.target.value)}
              />
            </label>
            <label className="block">
              Slug
              <input
                className={input}
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                maxLength={160}
                value={draft.slug}
                onChange={(e) => change('slug', e.target.value)}
              />
            </label>
            <label className="block">
              Resumo
              <textarea
                className={input}
                maxLength={4000}
                value={draft.description ?? ''}
                onChange={(e) => change('description', e.target.value)}
              />
            </label>
            <label className="block">
              Conteúdo em Markdown
              <textarea
                className={input}
                rows={12}
                maxLength={250000}
                value={draft.content_markdown}
                onChange={(e) => change('content_markdown', e.target.value)}
              />
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <button className={button}>Salvar rascunho</button>
              {dirty && (
                <button
                  type="button"
                  className={button}
                  onClick={() => {
                    setDraft(null);
                    setDirty(false);
                    setMessage('Edição descartada.');
                  }}
                >
                  Descartar edição
                </button>
              )}
              {draft.id && !dirty && (
                <a
                  className="underline"
                  href={'/blog/' + draft.id + '/previa'}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir prévia salva
                </a>
              )}
            </div>
          </fieldset>
        </form>
      )}
      {draft?.id && draft.blog_review_token && !dirty && (
        <BlogRevisions
          key={draft.id + draft.blog_review_token}
          post={draft.id}
          expected={draft.blog_review_token}
        />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Buscar por título
          <input
            className={input}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          Situação
          <select
            className={input}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Todas</option>
            <option value="rascunho">Rascunho</option>
            <option value="publicado">Publicado</option>
          </select>
        </label>
      </div>
      <ul className="divide-y divide-white/20">
        {visible.map((post) => (
          <li
            key={post.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div className="min-w-0 break-words">
              <strong>{post.title}</strong>
              <p>{post.is_published ? 'Publicado' : 'Rascunho'}</p>
            </div>
            {!post.is_published && (
              <button
                className={button}
                disabled={busy || dirty}
                onClick={() => open(post.id)}
              >
                Editar
              </button>
            )}
          </li>
        ))}
      </ul>
      {visible.length === 0 && <p>Nenhum artigo na lista.</p>}
    </section>
  );
}
