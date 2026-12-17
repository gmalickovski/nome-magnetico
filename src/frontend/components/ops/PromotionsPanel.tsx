import { DiscountPreview } from './DiscountPreview';
import React, { useCallback, useEffect, useId, useState } from 'react';
import { opsFetch } from '../../ops/opsFetch';
import {
  formatDateTime,
  formatDiscount,
  formatProducts,
  localInputToIso,
  reaisToCents,
  STATE_CLASSES,
  STATE_LABELS,
  type RegistryState,
} from '../../../shared/promo-format';
import { fieldClass, ghostButtonClass, Pager, primaryButtonClass, ProductChips } from './promo-fields';
import { OpsConfirmDialog } from './ui/OpsConfirmDialog';
import { OpsResponsiveList, type OpsColumn } from './ui/OpsResponsiveList';
import { OpsSheet } from './ui/OpsSheet';

type Promotion = {
  id: string;
  name: string;
  product_types: string[];
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  banner_text: string | null;
  state: RegistryState;
};

type ListResponse = { promotions: Promotion[]; total: number; page: number; per_page: number };

const EMPTY_FORM = {
  name: '',
  products: [] as string[],
  discountType: 'percent' as 'percent' | 'fixed',
  discountValue: '',
  startsAt: '',
  endsAt: '',
  bannerText: '',
};

export function PromotionsPanel() {
  const [state, setState] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [archive,setArchive]=useState<{row:Promotion;mode:"archive"|"delete"}>();
  const [priceChange,setPriceChange]=useState<string>();
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [confirmRow, setConfirmRow] = useState<Promotion | null>(null);
  const createFormId = useId();

  const load = useCallback(async (nextPage: number, nextState: string) => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(nextPage) });
    if (nextState) params.set('state', nextState);
    const response = await opsFetch<ListResponse>(`/api/ops/promotions?${params.toString()}`);
    if (response.ok) {
      setResult(response.data);
      setPage(nextPage);
    } else {
      setError(response.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load(1, '');
  }, [load]);

  function openPromotion(row: Promotion, duplicate: boolean) {
    const local = (iso:string) => {
      const d = new Date(iso);
      d.setMinutes(d.getMinutes()-d.getTimezoneOffset());
      return d.toISOString().slice(0,16);
    };
    setEditing(duplicate ? null : row);
    setForm({name:row.name,products:row.product_types,discountType:row.discount_type,
      discountValue:String(row.discount_type === 'fixed' ? row.discount_value / 100 : row.discount_value),
      startsAt:local(row.starts_at),endsAt:local(row.ends_at),bannerText:row.banner_text ?? ''});
    setFormError('');
    setFormOpen(true);
  }

  async function onCreate(event?: React.FormEvent, confirmed=false) {
    event?.preventDefault();
    setFormError('');
    setNotice('');

    const discountValue =
      form.discountType === 'percent' ? parseInt(form.discountValue, 10) : reaisToCents(form.discountValue);
    if (!discountValue || discountValue <= 0 || (form.discountType === 'percent' && discountValue > 100)) {
      setFormError(form.discountType === 'percent' ? 'Informe um percentual de 1 a 100.' : 'Informe um valor em reais.');
      return;
    }

    const endsAt = localInputToIso(form.endsAt);
    if (!endsAt) {
      setFormError('Informe a data de fim.');
      return;
    }
    const startsAt = localInputToIso(form.startsAt);

    if (editing?.state === 'active' && !confirmed) {
      type Prices={preview:{label:string;final:number;base:number}[]};
      const preview=(type:'percent'|'fixed',value:number,products:string[])=>opsFetch<Prices>('/api/ops/discount-preview',{
        method:'POST',body:{kind:'promotion',discount_type:type,discount_value:value,product_types:products}
      });
      const [before,after]=await Promise.all([preview(editing.discount_type,editing.discount_value,editing.product_types),
        preview(form.discountType,discountValue,form.products)]);
      if (!before.ok || !after.ok) {setFormError('Falha ao comparar os preços.');return;}
      const rows=new Map([...before.data.preview,...after.data.preview].map(row=>[row.label,row]));
      const money=(cents:number)=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
      setPriceChange([...rows.values()].map(row=>{
        const old=before.data.preview.find(p=>p.label===row.label)?.final ?? row.base;
        const next=after.data.preview.find(p=>p.label===row.label)?.final ?? row.base;
        return `${row.label}: ${money(old)} → ${money(next)}`;
      }).join(' · '));
      return;
    }
    setPriceChange(undefined);
    setSaving(true);
    const response = await opsFetch<{ promotion: Promotion }>('/api/ops/promotions', {
      method: 'POST',
      body: {
        edit_id: editing?.id,
        name: form.name,
        product_types: form.products,
        discount_type: form.discountType,
        discount_value: discountValue,
        starts_at: startsAt,
        ends_at: endsAt,
        banner_text: form.bannerText.trim() || null,
      },
    });
    setSaving(false);

    if (!response.ok) {
      setFormError(response.error);
      return;
    }
    setForm(EMPTY_FORM);
    setFormOpen(false);
    setNotice(editing ? 'Promoção atualizada.' : 'Promoção criada.');
    void load(1, state);
  }

  async function confirmToggle() {
    if (!confirmRow) return;
    const row = confirmRow;
    const next = !row.is_active;

    setBusyId(row.id);
    setNotice('');
    setError('');
    const response = await opsFetch<{ promotion: Promotion }>(`/api/ops/promotions/${row.id}`, {
      method: 'PATCH',
      body: { is_active: next },
    });
    setBusyId('');
    setConfirmRow(null);

    if (!response.ok) {
      setError(response.error);
      return;
    }
    setNotice(next ? 'Promoção reativada.' : 'Promoção desativada.');
    void load(page, state);
  }

  const columns: OpsColumn<Promotion>[] = [
    {
      key: 'name',
      header: 'Promoção',
      cell: (row) => (
        <>
          <p className="text-[#e5e2e1]">{row.name}</p>
          <p className="mt-1 text-xs text-[#76746a]">{formatProducts(row.product_types)}</p>
          {row.banner_text && (
            <p className="mt-1 max-w-[280px] truncate text-xs text-[#d7c6ff]" title={row.banner_text}>
              {row.banner_text}
            </p>
          )}
        </>
      ),
    },
    {
      key: 'discount',
      header: 'Desconto',
      className: 'text-[#e5e2e1]',
      cell: (row) => formatDiscount(row.discount_type, row.discount_value),
    },
    {
      key: 'period',
      header: 'Período',
      className: 'text-[#76746a]',
      cell: (row) => (
        <>
          {formatDateTime(row.starts_at)}
          <br />
          até {formatDateTime(row.ends_at)}
        </>
      ),
    },
    {
      key: 'state',
      header: 'Situação',
      cell: (row) => (
        <span className={`rounded-full px-3 py-1 text-xs ${STATE_CLASSES[row.state]}`}>{STATE_LABELS[row.state]}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="block w-full sm:w-52 text-sm text-[#76746a]">
          Situação
          <select
            value={state}
            onChange={(event) => {
              setState(event.target.value);
              void load(1, event.target.value);
            }}
            className={`${fieldClass} mt-2 min-h-11`}
          >
            <option value="">Todas</option>
            <option value="active">Ativas</option>
            <option value="scheduled">Agendadas</option>
            <option value="expired">Expiradas</option>
            <option value="inactive">Desativadas</option>
            <option value="archived">Arquivadas</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm(EMPTY_FORM);
            setFormError('');
            setFormOpen(true);
          }}
          className={`${primaryButtonClass} min-h-11 w-full sm:w-auto`}
        >
          Nova promoção
        </button>
      </div>

      <OpsSheet
        open={formOpen}
        onClose={() => {
          if (!saving) setFormOpen(false);
        }}
        closeDisabled={saving}
        title={editing ? "Editar promoção" : "Nova promoção"}
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => setFormOpen(false)}
              className={`${ghostButtonClass} min-h-11 px-5 text-sm`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form={createFormId}
              disabled={saving}
              className={`${primaryButtonClass} min-h-11`}
            >
              {saving ? 'Salvando…' : editing ? 'Salvar promoção' : 'Criar promoção'}
            </button>
          </div>
        }
      >
        <form id={createFormId} onSubmit={onCreate} className="grid gap-4">
          <label className="block text-sm text-[#76746a]">
            Nome
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              maxLength={80}
              required
              placeholder="Ex.: Lua Cheia de outubro"
              className={`${fieldClass} mt-2 min-h-11`}
            />
          </label>
          <label className="block text-sm text-[#76746a]">
            Texto do banner (opcional)
            <input
              value={form.bannerText}
              onChange={(event) => setForm({ ...form, bannerText: event.target.value })}
              maxLength={280}
              placeholder="Ex.: Lua Cheia — 20% até domingo"
              className={`${fieldClass} mt-2 min-h-11`}
            />
          </label>

          <div>
            <p className="mb-2 text-sm text-[#76746a]">Produtos</p>
            <ProductChips value={form.products} onChange={(products) => setForm({ ...form, products })} />
          </div>

          <label className="block text-sm text-[#76746a]">
            Tipo de desconto
            <select
              value={form.discountType}
              onChange={(event) =>
                setForm({ ...form, discountType: event.target.value as 'percent' | 'fixed', discountValue: '' })
              }
              className={`${fieldClass} mt-2 min-h-11`}
            >
              <option value="percent">Percentual</option>
              <option value="fixed">Valor fixo (R$)</option>
            </select>
          </label>
          <label className="block text-sm text-[#76746a]">
            {form.discountType === 'percent' ? 'Percentual (1 a 100)' : 'Valor em reais'}
            <input
              value={form.discountValue}
              onChange={(event) => setForm({ ...form, discountValue: event.target.value })}
              inputMode={form.discountType === 'percent' ? 'numeric' : 'decimal'}
              required
              placeholder={form.discountType === 'percent' ? '20' : '15,00'}
              className={`${fieldClass} mt-2 min-h-11`}
            />
          </label>

          <label className="block text-sm text-[#76746a]">
            Início (opcional, padrão agora)
            <input
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
              className={`${fieldClass} mt-2 min-h-11`}
            />
          </label>
          <label className="block text-sm text-[#76746a]">
            Fim
            <input
              type="datetime-local"
              value={form.endsAt}
              onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
              required
              className={`${fieldClass} mt-2 min-h-11`}
            />
          </label>

          <DiscountPreview kind="promotion" type={form.discountType} value={form.discountValue} products={form.products}/>
          {formError && (
            <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300" role="alert">
              {formError}
            </p>
          )}
        </form>
      </OpsSheet>

      {notice && <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300" role="status">{notice}</p>}
      {error && <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300" role="alert">{error}</p>}

      <OpsResponsiveList
        caption="Promoções"
        columns={columns}
        rows={result?.promotions ?? []}
        getKey={(row) => row.id}
        loading={loading}
        loaded={Boolean(result)}
        loadingText="Carregando promoções…"
        emptyText="Nenhuma promoção encontrada."
        rowActions={(row) => (
          <div className="flex flex-wrap gap-2">
          {row.state!=='archived' && <button type="button" className={ghostButtonClass} onClick={()=>setArchive({row,mode:"archive"})}>Arquivar</button>}
          <button type="button" className={ghostButtonClass} onClick={()=>setArchive({row,mode:"delete"})}>Excluir</button>
          <button disabled={row.state==='archived'} type="button" className={ghostButtonClass} onClick={()=>openPromotion(row,false)}>Editar</button>
          <button type="button" className={ghostButtonClass} onClick={()=>openPromotion(row,true)}>Duplicar</button>
          <button
            type="button"
            disabled={busyId === row.id}
            onClick={() => setConfirmRow(row)}
            className={`${ghostButtonClass} min-h-11 px-4`}
          >
            {row.is_active ? 'Desativar' : 'Reativar'}
          </button>
          </div>
        )}
        renderCard={(row) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-[#e5e2e1] break-words">{row.name}</p>
                <p className="mt-0.5 text-xs text-[#76746a]">{formatProducts(row.product_types)}</p>
              </div>
              <span className={`shrink-0 rounded-full px-3 py-1 text-xs ${STATE_CLASSES[row.state]}`}>
                {STATE_LABELS[row.state]}
              </span>
            </div>
            <p className="text-sm font-medium text-[#f2ca50]">
              {formatDiscount(row.discount_type, row.discount_value)}
            </p>
            {row.banner_text && <p className="text-xs text-[#d7c6ff] break-words">{row.banner_text}</p>}
            <p className="text-xs text-[#76746a]">
              {formatDateTime(row.starts_at)} até {formatDateTime(row.ends_at)}
            </p>
          </div>
        )}
      />

      <Pager
        page={page}
        perPage={result?.per_page ?? 20}
        total={result?.total ?? 0}
        loading={loading}
        onPage={(next) => void load(next, state)}
      />

      <OpsConfirmDialog open={Boolean(archive)} title={archive?.mode==="delete"?"Excluir promoção?":"Arquivar promoção?"} effect="Se a promoção pode ter circulado, seu histórico será preservado pelo arquivamento."
        confirmLabel={archive?.mode==="delete"?"Excluir":"Arquivar"} onCancel={()=>setArchive(undefined)} onConfirm={async ()=>{
          if (!archive) return;
          const response=await opsFetch<{action:string}>(`/api/ops/promotions/${archive.row.id}?mode=${archive.mode}`,{method:'DELETE'});
          setArchive(undefined);
          if (!response.ok) setError(response.error); else {setNotice(response.data.action==="deleted"?"Promoção excluída.":"Promoção arquivada.");void load(1,state);}
        }}/>
      <OpsConfirmDialog open={priceChange!==undefined} title="Alterar promoção ativa?" effect={priceChange ?? ''}
        confirmLabel="Salvar alteração" onCancel={()=>setPriceChange(undefined)} onConfirm={()=>void onCreate(undefined,true)} />
      <OpsConfirmDialog
        open={Boolean(confirmRow)}
        title={
          confirmRow
            ? confirmRow.is_active
              ? `Desativar promoção "${confirmRow.name}"?`
              : `Reativar promoção "${confirmRow.name}"?`
            : ''
        }
        effect={
          confirmRow?.is_active
            ? 'A promoção deixa de valer na landing e no checkout.'
            : 'A promoção volta a valer na landing e no checkout.'
        }
        confirmLabel={confirmRow?.is_active ? 'Desativar' : 'Reativar'}
        tone={confirmRow?.is_active ? 'danger' : 'default'}
        busy={Boolean(confirmRow && busyId === confirmRow.id)}
        onConfirm={() => void confirmToggle()}
        onCancel={() => {
          if (!busyId) setConfirmRow(null);
        }}
      />
    </div>
  );
}
