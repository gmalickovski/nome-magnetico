import React, { useEffect, useState } from 'react';
import { OpsFilters } from './ui/OpsFilters';
import { OpsResponsiveList, type OpsColumn } from './ui/OpsResponsiveList';

type OpsUser = {
  id: string;
  email: string;
  nome: string | null;
  role: string;
  is_test: boolean;
  test_ends_at: string | null;
  created_at: string;
  active_products: string[];
};

type ListResponse = {
  users: OpsUser[];
  total: number;
  page: number;
  per_page: number;
};

const PRODUCT_LABELS: Record<string, string> = {
  nome_social: 'Nome Social',
  nome_bebe: 'Bebê',
  nome_empresa: 'Empresa',
};

const fieldClass =
  'w-full min-h-11 rounded-full bg-[#0c0c0c] px-4 py-2.5 text-sm text-[#e5e2e1] outline outline-1 outline-[#d7c6ff]/15 placeholder:text-[#76746a] focus:outline-[#d7c6ff]/40';

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(date);
}

function testLabel(user: OpsUser): string | null {
  if (!user.is_test) return null;
  if (user.test_ends_at && new Date(user.test_ends_at).getTime() <= Date.now()) return 'Teste expirado';
  return 'Teste';
}

export function UsersList() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [isTest, setIsTest] = useState('');
  const [applied, setApplied] = useState({ q: '', role: '', isTest: '' });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ListResponse | null>(null);
  const [loaded, setLoaded] = useState(false);

  async function load(nextPage: number, filters: { q: string; role: string; isTest: string }) {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (filters.q.trim()) params.set('q', filters.q.trim());
    if (filters.role) params.set('role', filters.role);
    if (filters.isTest) params.set('is_test', filters.isTest);
    params.set('page', String(nextPage));

    try {
      const response = await fetch(`/api/ops/users?${params.toString()}`, { headers: { Accept: 'application/json' } });
      if (response.status === 401) {
        window.location.href = '/login?redirect=/users';
        return;
      }
      if (response.status === 403) {
        window.location.href = '/sem-permissao';
        return;
      }
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setError(body?.error ?? 'Erro ao listar usuários');
        setLoading(false);
        return;
      }
      setResult(body as ListResponse);
      setPage(nextPage);
      setLoaded(true);
    } catch {
      setError('Não foi possível carregar a lista.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1, { q: '', role: '', isTest: '' });
  }, []);

  function applyFilters() {
    const next = { q, role, isTest };
    setApplied(next);
    void load(1, next);
  }

  function clearFilters() {
    const empty = { q: '', role: '', isTest: '' };
    setQ('');
    setRole('');
    setIsTest('');
    setApplied(empty);
    void load(1, empty);
  }

  const activeFiltersCount = [applied.q.trim(), applied.role, applied.isTest].filter(Boolean).length;
  const total = result?.total ?? 0;
  const perPage = result?.per_page ?? 20;
  const from = total === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);
  const hasPrev = page > 1;
  const hasNext = page * perPage < total;

  const columns: OpsColumn<OpsUser>[] = [
    {
      key: 'email',
      header: 'Email',
      cell: (user) => (
        <a href={`/users/${user.id}`} className="text-[#f2ca50] transition-colors duration-700 hover:text-[#d4af37]">
          {user.email}
        </a>
      ),
    },
    {
      key: 'nome',
      header: 'Nome',
      className: 'text-[#e5e2e1]',
      cell: (user) => user.nome || '—',
    },
    {
      key: 'role',
      header: 'Papel',
      cell: (user) => (
        <span className={`rounded-full px-3 py-1 text-xs ${user.role === 'admin' ? 'bg-[#f2ca50]/15 text-[#f2ca50]' : 'bg-white/5 text-[#76746a]'}`}>
          {user.role === 'admin' ? 'Admin' : 'Usuário'}
        </span>
      ),
    },
    {
      key: 'test',
      header: 'Teste',
      className: 'text-[#e5e2e1]',
      cell: (user) => testLabel(user) ?? '—',
    },
    {
      key: 'products',
      header: 'Produtos ativos',
      cell: (user) => (
        <div className="flex flex-wrap gap-2">
          {user.active_products.length === 0 && <span className="text-[#76746a]">—</span>}
          {user.active_products.map((product) => (
            <span key={product} className="rounded-full bg-[#d7c6ff]/10 px-3 py-1 text-xs text-[#d7c6ff]">
              {PRODUCT_LABELS[product] ?? product}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: 'created',
      header: 'Cadastro',
      className: 'text-[#76746a]',
      cell: (user) => formatDate(user.created_at),
    },
  ];

  return (
    <div className="space-y-8">
      <OpsFilters
        activeCount={activeFiltersCount}
        onSubmit={applyFilters}
        onClear={clearFilters}
        desktopClassName="grid gap-4 rounded-2xl bg-[#1c1b1a] p-5 md:grid-cols-[1.4fr_0.8fr_0.8fr_auto] md:items-end"
      >
        <label className="block text-sm text-[#76746a]">
          Busca
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Email ou nome"
            className={`${fieldClass} mt-2`}
          />
        </label>
        <label className="block text-sm text-[#76746a]">
          Papel
          <select value={role} onChange={(event) => setRole(event.target.value)} className={`${fieldClass} mt-2`}>
            <option value="">Todos</option>
            <option value="admin">Admin</option>
            <option value="user">Usuário</option>
          </select>
        </label>
        <label className="block text-sm text-[#76746a]">
          Acesso teste
          <select value={isTest} onChange={(event) => setIsTest(event.target.value)} className={`${fieldClass} mt-2`}>
            <option value="">Todos</option>
            <option value="true">Só teste</option>
            <option value="false">Sem teste</option>
          </select>
        </label>
      </OpsFilters>

      {error && <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      <OpsResponsiveList
        caption="Usuários do Nome Magnético"
        columns={columns}
        rows={result?.users ?? []}
        getKey={(user) => user.id}
        loading={loading}
        loaded={loaded}
        loadingText="Carregando usuários…"
        emptyText="Nenhum usuário encontrado."
        renderCard={(user) => {
          const trial = testLabel(user);
          return (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <a
                    href={`/users/${user.id}`}
                    className="inline-flex min-h-11 items-center break-all text-sm font-semibold text-[#f2ca50] hover:text-[#d4af37]"
                  >
                    {user.email}
                  </a>
                  {user.nome && <p className="text-xs text-[#e5e2e1] break-words">{user.nome}</p>}
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs ${user.role === 'admin' ? 'bg-[#f2ca50]/15 text-[#f2ca50]' : 'bg-white/5 text-[#76746a]'}`}>
                  {user.role === 'admin' ? 'Admin' : 'Usuário'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#76746a]">
                <span>Cadastro: {formatDate(user.created_at)}</span>
                {trial && <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[#e5e2e1]">{trial}</span>}
              </div>
              {user.active_products.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {user.active_products.map((product) => (
                    <span key={product} className="rounded-full bg-[#d7c6ff]/10 px-3 py-1 text-xs text-[#d7c6ff]">
                      {PRODUCT_LABELS[product] ?? product}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-[#76746a]">
        <p>{loaded ? `${from}–${to} de ${total}` : ' '}</p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!hasPrev || loading}
            onClick={() => void load(page - 1, applied)}
            className="min-h-11 rounded-full bg-[#1c1b1a] px-5 py-2 text-[#e5e2e1] disabled:opacity-40"
          >
            Anterior
          </button>
          <button
            type="button"
            disabled={!hasNext || loading}
            onClick={() => void load(page + 1, applied)}
            className="min-h-11 rounded-full bg-[#1c1b1a] px-5 py-2 text-[#e5e2e1] disabled:opacity-40"
          >
            Próxima
          </button>
        </div>
      </div>
    </div>
  );
}
