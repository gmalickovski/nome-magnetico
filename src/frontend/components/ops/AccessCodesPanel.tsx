import { DiscountPreview } from './DiscountPreview';
import React, { useCallback, useEffect, useId, useState } from 'react';
import { opsFetch } from '../../ops/opsFetch';
import {
  formatDateTime,
  formatDiscount,
  formatProducts,
  KIND_LABELS,
  localInputToIso,
  reaisToCents,
  STATE_CLASSES,
  STATE_LABELS,
  type RegistryState,
} from '../../../shared/promo-format';
import { fieldClass, ghostButtonClass, Pager, primaryButtonClass, ProductChips } from './promo-fields';
import { OpsConfirmDialog } from './ui/OpsConfirmDialog';
import { OpsFilters } from './ui/OpsFilters';
import { OpsResponsiveList, type OpsColumn } from './ui/OpsResponsiveList';
import { OpsSheet } from './ui/OpsSheet';

type Kind = 'trial' | 'gift' | 'coupon';

type AccessCode = {
  id: string;
  code: string;
  kind: Kind;
  coupon_type?: string | null;
  starts_at?:string | null;
  batch_id?:string | null;
  reason?: string | null;
  created_by?:string | null;
  product_types: string[];
  trial_days: number | null;
  discount_type: 'percent' | 'fixed' | null;
  discount_value: number | null;
  expires_at: string | null;
  note: string | null;
  is_active: boolean;
  max_uses: number | null;
  excluded_user_ids: string[];
  new_customers_only: boolean;
  state: RegistryState;
  redemptions: number | null;
};

type ListResponse = { access_codes: AccessCode[]; total: number; page: number; per_page: number };

type Filters = { q: string; kind: string; state: string };

const EMPTY_FILTERS: Filters = { q: '', kind: '', state: '' };

type EligibilityForm = { excludedUserIds: string; newCustomersOnly: boolean };

const EMPTY_ELIGIBILITY: EligibilityForm = { excludedUserIds: '', newCustomersOnly: false };

const EMPTY_FORM = {
  code: '',
  kind: 'trial' as Kind,
  couponType: 'trial', reason: 'teste', startsAt: '', boundEmail: '', quantity: '10',
  products: [] as string[],
  trialDays: '7',
  discountType: 'percent' as 'percent' | 'fixed',
  discountValue: '',
  expiresAt: '',
  note: '',
  maxUses: '',
  eligibility: EMPTY_ELIGIBILITY,
};

function eligibilityBody(form: EligibilityForm) {
  return {
    excluded_user_ids: form.excludedUserIds.split(/[\s,]+/).filter(Boolean),
    new_customers_only: form.newCustomersOnly,
  };
}

function CouponEligibilityFields({ value, onChange }: {
  value: EligibilityForm;
  onChange: (value: EligibilityForm) => void;
}) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-2 text-sm font-medium text-[#e5e2e1]">Elegibilidade do cupom</legend>
      <label className="block text-sm text-[#e5e2e1]">
        IDs de usuários excluídos (opcional)
        <textarea
          value={value.excludedUserIds}
          onChange={(event) => onChange({ ...value, excludedUserIds: event.target.value })}
          rows={2}
          spellCheck={false}
          placeholder="UUIDs separados por vírgula ou quebra de linha"
          className={`${fieldClass} mt-2 w-full rounded-2xl font-mono`}
        />
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm text-[#e5e2e1]">
        <input
          type="checkbox"
          checked={value.newCustomersOnly}
          onChange={(event) => onChange({ ...value, newCustomersOnly: event.target.checked })}
        />
        Somente novos clientes
      </label>
      <p className="text-sm text-[#a0a0a0]">Uma assinatura anterior sem reembolso impede o uso, mesmo após expirar.</p>
    </fieldset>
  );
}

function usesLabel(row: AccessCode): string {
  const used = row.redemptions ?? 0;
  if (row.max_uses == null) return `${used} / ∞`;
  return `${used} / ${row.max_uses}`;
}

function benefit(row: AccessCode): string {
  if (row.kind === 'coupon') return formatDiscount(row.discount_type, row.discount_value);
  return row.trial_days ? `${row.trial_days} ${row.trial_days === 1 ? 'dia' : 'dias'} de acesso` : '—';
}

export function AccessCodesPanel() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail,setDetail] = useState<{code:string;reason?:string|null;creator?:string|null;totalCents:number;uses:{date:string;account:string;paid:number|null}[]}>();
  const [retiring,setRetiring]=useState<{row:AccessCode;mode:"delete"|"archive"}>();
  const [ruleId,setRuleId]=useState<string | null>(null);
  const [batchCodes, setBatchCodes] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState<{ id: string; code: string; eligibility: EligibilityForm } | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [confirmRow, setConfirmRow] = useState<AccessCode | null>(null);
  const createFormId = useId();
  const editFormId = useId();

  const load = useCallback(async (nextPage: number, next: Filters) => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(nextPage) });
    if (next.q.trim()) params.set('q', next.q.trim());
    if (next.kind) params.set('kind', next.kind);
    if (next.state) params.set('state', next.state);
    const response = await opsFetch<ListResponse>(`/api/ops/access-codes?${params.toString()}`);
    if (response.ok) {
      setResult(response.data);
      setPage(nextPage);
    } else {
      setError(response.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load(1, EMPTY_FILTERS);
  }, [load]);

  function applyFilters() {
    setApplied(filters);
    void load(1, filters);
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    void load(1, EMPTY_FILTERS);
  }

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    setFormError('');
    setNotice('');

    const body: Record<string, unknown> = {
      code: form.code,
      kind: form.kind,
      coupon_type: form.couponType,
      reason: form.reason,
      ...(form.couponType === 'lote' ? {quantity:Number(form.quantity)} : {}),
      ...(form.startsAt ? { starts_at: localInputToIso(form.startsAt) } : {}),
      ...(form.couponType === 'pessoal' ? { bound_email: form.boundEmail.trim() } : {}),
      product_types: form.products,
      note: form.note.trim() || null,
    };

    if (form.kind === 'coupon') {
      const value =
        form.discountType === 'percent' ? parseInt(form.discountValue, 10) : reaisToCents(form.discountValue);
      if (!value || value <= 0 || (form.discountType === 'percent' && value > 100)) {
        setFormError(form.discountType === 'percent' ? 'Informe um percentual de 1 a 100.' : 'Informe um valor em reais.');
        return;
      }
      body.discount_type = form.discountType;
      body.discount_value = value;
      Object.assign(body, eligibilityBody(form.eligibility));
    } else {
      const days = parseInt(form.trialDays, 10);
      if (!days || days < 1 || days > 365) {
        setFormError('Informe de 1 a 365 dias de acesso.');
        return;
      }
      body.trial_days = days;
    }

    if (form.maxUses.trim()) {
      const maxUses = parseInt(form.maxUses, 10);
      if (!maxUses || maxUses < 1) {
        setFormError('Limite de usos deve ser um número inteiro a partir de 1, ou vazio para ilimitado.');
        return;
      }
      body.max_uses = maxUses;
    }

    if (form.expiresAt) {
      const iso = localInputToIso(form.expiresAt);
      if (!iso) {
        setFormError('Validade inválida.');
        return;
      }
      body.expires_at = iso;
    }

    setSaving(true);
    const response = await opsFetch<{ access_code: AccessCode } | {codes:string[]}>(ruleId ? `/api/ops/access-codes/${ruleId}` : '/api/ops/access-codes', {
      method: ruleId ? 'PATCH' : 'POST',
      body: ruleId ? {reason:body.reason,note:body.note,expires_at:body.expires_at,max_uses:body.max_uses ?? null,product_types:body.product_types} : body,
    });
    setSaving(false);

    if (!response.ok) {
      setFormError(response.error);
      return;
    }
    setForm(EMPTY_FORM);
    setFormOpen(false);
    if ('codes' in response.data) {
      setBatchCodes(response.data.codes);
      setNotice(`Lote criado com ${response.data.codes.length} códigos.`);
    } else setNotice(ruleId ? "Regras atualizadas." : `Código ${response.data.access_code.code} criado.`);
    void load(1, applied);
  }

  function prepareRules(row:AccessCode, duplicate:boolean) {
    const local=(iso?:string|null)=>{
      if (!iso) return '';
      const date=new Date(iso);
      date.setMinutes(date.getMinutes()-date.getTimezoneOffset());
      return date.toISOString().slice(0,16);
    };
    setRuleId(duplicate ? null : row.id);
    setEditing(null);
    setForm({...EMPTY_FORM,kind:row.kind,code:duplicate?'':row.code,
      couponType:row.coupon_type ?? (row.kind==='coupon'?'campanha':'trial'),
      products:row.product_types,discountType:row.discount_type??'percent',
      discountValue:row.discount_value ? String(row.discount_type==='fixed'?row.discount_value/100:row.discount_value) : '',
      startsAt:local(row.starts_at),expiresAt:local(row.expires_at),maxUses:String(row.max_uses??''),
      trialDays:String(row.trial_days??7),note:row.note??'',reason:row.reason??'teste',
      eligibility:{excludedUserIds:row.excluded_user_ids.join(' '),newCustomersOnly:row.new_customers_only}});
    setFormError('');
    setFormOpen(true);
  }

  async function showUsage(row:AccessCode) {
    const response=await opsFetch<{totalCents:number;uses:{date:string;account:string;paid:number|null}[]}>(`/api/ops/access-codes/${row.id}`);
    if (!response.ok) {setError(response.error);return;}
    setDetail({...response.data,code:row.code,reason:row.reason,creator:row.created_by});
  }

  async function retire(row: AccessCode, mode:'delete'|'archive') {
    setRetiring(undefined);
    const response=await opsFetch<{action:string}>(`/api/ops/access-codes/${row.id}?mode=${mode}`,{method:'DELETE'});
    if (!response.ok) {setError(response.error);return;}
    setNotice(response.data.action === 'deleted' ? 'Código excluído.' : 'Código arquivado.');
    void load(page, applied);
  }

  function editEligibility(row: AccessCode) {
    setFormOpen(false);
    setFormError('');
    setNotice('');
    setEditing({
      id: row.id,
      code: row.code,
      eligibility: {
        excludedUserIds: row.excluded_user_ids.join('\n'),
        newCustomersOnly: row.new_customers_only,
      },
    });
  }

  async function saveEligibility(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setFormError('');
    setSaving(true);
    const response = await opsFetch<{ access_code: AccessCode }>(`/api/ops/access-codes/${editing.id}`, {
      method: 'PATCH',
      body: eligibilityBody(editing.eligibility),
    });
    setSaving(false);
    if (!response.ok) {
      setFormError(response.error);
      return;
    }
    const editedCode = editing.code;
    setEditing(null);
    setNotice(`Elegibilidade do cupom ${editedCode} atualizada.`);
    void load(page, applied);
  }

  async function confirmToggle() {
    if (!confirmRow) return;
    const row = confirmRow;
    const next = !row.is_active;

    setBusyId(row.id);
    setNotice('');
    setError('');
    const response = await opsFetch<{ access_code: AccessCode }>(`/api/ops/access-codes/${row.id}`, {
      method: 'PATCH',
      body: { is_active: next },
    });
    setBusyId('');
    setConfirmRow(null);

    if (!response.ok) {
      setError(response.error);
      return;
    }
    setNotice(next ? 'Código reativado.' : 'Código desativado.');
    void load(page, applied);
  }

  const activeFiltersCount = [applied.q.trim(), applied.kind, applied.state].filter(Boolean).length;

  const columns: OpsColumn<AccessCode>[] = [
    {
      key: 'code',
      header: 'Código',
      cell: (row) => (
        <>
          <p className="font-mono tracking-wider text-[#f2ca50]">{row.code}</p>
          <p className="mt-1 text-xs text-[#76746a]">{formatProducts(row.product_types)}</p>
          {row.reason && <p>Motivo: {row.reason}</p>}
          {row.note && (
            <p className="mt-1 max-w-[260px] truncate text-xs text-[#76746a]" title={row.note}>
              {row.note}
            </p>
          )}
        </>
      ),
    },
    {
      key: 'kind',
      header: 'Tipo',
      className: 'text-[#e5e2e1]',
      cell: (row) => row.coupon_type ?? KIND_LABELS[row.kind] ?? row.kind,
    },
    {
      key: 'benefit',
      header: 'Benefício',
      className: 'text-[#e5e2e1]',
      cell: (row) => (
        <>
          {benefit(row)}
          {row.new_customers_only && <p className="mt-1 text-xs text-[#a0a0a0]">Somente novos clientes</p>}
        </>
      ),
    },
    {
      key: 'expires',
      header: 'Validade',
      className: 'text-[#76746a]',
      cell: (row) => (row.expires_at ? formatDateTime(row.expires_at) : 'Sem validade'),
    },
    {
      key: 'uses',
      header: 'Usos',
      className: 'text-[#76746a]',
      cell: (row) => usesLabel(row),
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
      {detail && <section><h3>Detalhe de {detail.code}</h3><p>Motivo: {detail.reason ?? 'Sem registro'} · Criado por: {detail.creator ?? 'Sem registro'}</p>
        <p>Receita sem reembolsos: {(detail.totalCents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</p>
        <ul>{detail.uses.map((use,i)=><li key={i}>{formatDateTime(use.date)} · {use.account} · {use.paid===null?'Sem valor conciliado':(use.paid/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</li>)}</ul>
        <button className={ghostButtonClass} onClick={()=>setDetail(undefined)}>Fechar detalhe</button></section>}
      {batchCodes.length > 0 && <div className="space-y-2">
        <label>Códigos do lote (CSV)<textarea readOnly className={fieldClass}
          value={['codigo', ...batchCodes].join('\n')} onFocus={e => e.target.select()} /></label>
        <a className={ghostButtonClass} download="cupons-lote.csv"
          href={'data:text/csv;charset=utf-8,' + encodeURIComponent(['codigo', ...batchCodes].join('\r\n'))}>
          Baixar CSV
        </a>
      </div>}
      <OpsFilters
        activeCount={activeFiltersCount}
        onSubmit={applyFilters}
        onClear={clearFilters}
        desktopClassName="grid gap-4 rounded-2xl bg-[#1c1b1a] p-5 md:grid-cols-[1.2fr_0.9fr_0.9fr_auto] md:items-end"
        trailing={
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setEditing(null);
              setRuleId(null);
              setForm(EMPTY_FORM);
              setFormError('');
              setFormOpen(true);
            }}
            className={`${primaryButtonClass} min-h-11`}
          >
            Novo código
          </button>
        }
      >
        <label className="block text-sm text-[#76746a]">
          Busca
          <input
            value={filters.q}
            onChange={(event) => setFilters({ ...filters, q: event.target.value })}
            placeholder="Código ou nota"
            className={`${fieldClass} mt-2 min-h-11`}
          />
        </label>
        <label className="block text-sm text-[#76746a]">
          Tipo
          <select
            value={filters.kind}
            onChange={(event) => setFilters({ ...filters, kind: event.target.value })}
            className={`${fieldClass} mt-2 min-h-11`}
          >
            <option value="">Todos</option>
            <option value="trial">Teste</option>
            <option value="gift">Presente</option>
            <option value="coupon">Cupom</option>
          </select>
        </label>
        <label className="block text-sm text-[#76746a]">
          Situação
          <select
            value={filters.state}
            onChange={(event) => setFilters({ ...filters, state: event.target.value })}
            className={`${fieldClass} mt-2 min-h-11`}
          >
            <option value="">Ativos e agendados</option>
            <option value="active">Ativos</option>
            <option value="scheduled">Agendados</option>
            <option value="closed">Encerrados</option>
            <option value="archived">Arquivados</option>
            <option value="expired">Expirados</option>
            <option value="inactive">Desativados</option>
          </select>
        </label>
      </OpsFilters>

      <OpsSheet
        open={formOpen}
        onClose={() => {
          if (!saving) setFormOpen(false);
        }}
        closeDisabled={saving}
        title={ruleId ? "Editar regras do código" : "Novo código de acesso"}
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
              {saving ? 'Salvando…' : ruleId ? 'Salvar regras' : 'Criar código'}
            </button>
          </div>
        }
      >
        <form id={createFormId} onSubmit={onCreate} className="grid gap-4">
          <label className="block text-sm">
            Tipo
            <select disabled={Boolean(ruleId)} value={form.couponType} className={fieldClass} onChange={(event) => {
              const couponType = event.target.value;
              const single = couponType === 'presente' || couponType === 'pessoal';
              const end = new Date();
              end.setDate(end.getDate() + 30);
              end.setMinutes(end.getMinutes() - end.getTimezoneOffset());
              setForm({ ...form, couponType, kind: couponType === 'trial' ? 'trial' : 'coupon',
                expiresAt: single ? end.toISOString().slice(0, 16) : form.expiresAt,
                maxUses: (single || couponType === 'lote') ? '1' : '', boundEmail: '' });
            }}>
              <option value="trial">Acesso grátis</option><option value="campanha">Campanha</option>
              <option value="lote">Lote</option><option value="presente">Presente transferível</option><option value="pessoal">Pessoal</option>
            </select>
          </label>
          {form.couponType === 'lote' && <label>Quantidade<input type="number" min={1} max={1000} required value={form.quantity}
            className={fieldClass} onChange={e=>setForm({...form,quantity:e.target.value})}/></label>}
          <label>Motivo<select className={fieldClass} value={form.reason} onChange={e => setForm({...form, reason:e.target.value})}>
            <option value="campanha">Campanha</option><option value="desculpas">Desculpas</option>
            <option value="parceiro">Parceiro</option><option value="retencao">Retenção</option><option value="teste">Teste</option>
          </select></label>
          {!ruleId && form.couponType === 'pessoal' && <label>E-mail autorizado<input type="email" required className={fieldClass}
            value={form.boundEmail} onChange={e => setForm({...form,boundEmail:e.target.value})}/></label>}
          <label>Início<input type="datetime-local" required={form.couponType === 'campanha'} className={fieldClass}
            disabled={Boolean(ruleId)} value={form.startsAt} onChange={e => setForm({...form,startsAt:e.target.value})}/></label>
          <label className="block text-sm text-[#76746a]">
            {form.couponType === 'lote' ? 'Prefixo do lote' : 'Código'}
            <input
              disabled={Boolean(ruleId)} value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
              minLength={4} maxLength={32} pattern="[A-Z0-9\-]{4,32}"
              required
              placeholder="BEMVINDO7"
              className={`${fieldClass} mt-2 min-h-11 font-mono tracking-wider`}
            />
          </label>
          {!ruleId && <button type="button" className={ghostButtonClass} onClick={()=>{
            const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            const bytes=crypto.getRandomValues(new Uint8Array(10));
            setForm({...form,code:Array.from(bytes,b=>alphabet[b % alphabet.length]).join('')});
          }}>Gerar código</button>}
          {form.kind === 'coupon' ? (
            <>
              <label className="block text-sm text-[#76746a]">
                Tipo de desconto
                <select
                  disabled={Boolean(ruleId)} value={form.discountType}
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
                  disabled={Boolean(ruleId)} value={form.discountValue}
                  onChange={(event) => setForm({ ...form, discountValue: event.target.value })}
                  inputMode={form.discountType === 'percent' ? 'numeric' : 'decimal'}
                  required
                  placeholder={form.discountType === 'percent' ? '20' : '15,00'}
                  className={`${fieldClass} mt-2 min-h-11`}
                />
              </label>
            </>
          ) : (
            <label className="block text-sm text-[#76746a]">
              Dias de acesso (1 a 365)
              <input
                type="number"
                min={1}
                max={365}
                disabled={Boolean(ruleId)} value={form.trialDays}
                onChange={(event) => setForm({ ...form, trialDays: event.target.value })}
                required
                className={`${fieldClass} mt-2 min-h-11`}
              />
            </label>
          )}

          <label className="block text-sm text-[#76746a]">
            Validade do código
            <input
              type="datetime-local"
              required value={form.expiresAt}
              onChange={(event) => setForm({ ...form, expiresAt: event.target.value })}
              className={`${fieldClass} mt-2 min-h-11`}
            />
          </label>
          <label className="block text-sm text-[#76746a]">
            Limite de usos (opcional)
            <input
              type="number"
              min={1}
              disabled={['presente','pessoal','lote'].includes(form.couponType)} value={form.maxUses}
              onChange={(event) => setForm({ ...form, maxUses: event.target.value })}
              placeholder="Ilimitado"
              className={`${fieldClass} mt-2 min-h-11`}
            />
          </label>

          <div>
            <p className="mb-2 text-sm text-[#76746a]">Produtos</p>
            <ProductChips value={form.products} onChange={(products) => setForm({ ...form, products })} />
          </div>

          <label className="block text-sm text-[#76746a]">
            Nota interna (opcional)
            <input
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              maxLength={200}
              placeholder="Para que serve este código"
              className={`${fieldClass} mt-2 min-h-11`}
            />
          </label>

          {form.kind === 'coupon' && (
            <CouponEligibilityFields
              value={form.eligibility}
              onChange={(eligibility) => setForm({ ...form, eligibility })}
            />
          )}

          {form.kind === 'coupon' && <DiscountPreview kind="coupon" type={form.discountType} value={form.discountValue} products={form.products}/>}
          {formError && (
            <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300" role="alert">
              {formError}
            </p>
          )}
        </form>
      </OpsSheet>

      <OpsSheet
        open={Boolean(editing)}
        onClose={() => {
          if (!saving) setEditing(null);
        }}
        closeDisabled={saving}
        title={editing ? `Editar cupom ${editing.code}` : 'Editar cupom'}
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(null)}
              className={`${ghostButtonClass} min-h-11 px-5 text-sm`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form={editFormId}
              disabled={saving}
              className={`${primaryButtonClass} min-h-11`}
            >
              {saving ? 'Salvando…' : 'Salvar elegibilidade'}
            </button>
          </div>
        }
      >
        {editing && (
          <form id={editFormId} onSubmit={saveEligibility} className="grid gap-4">
            <CouponEligibilityFields
              value={editing.eligibility}
              onChange={(eligibility) => setEditing({ ...editing, eligibility })}
            />
            {formError && <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300" role="alert">{formError}</p>}
          </form>
        )}
      </OpsSheet>

      {notice && <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300" role="status">{notice}</p>}
      {error && <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300" role="alert">{error}</p>}

      <OpsResponsiveList
        caption="Códigos de acesso"
        columns={columns}
        rows={result?.access_codes ?? []}
        getKey={(row) => row.id}
        loading={loading}
        loaded={Boolean(result)}
        loadingText="Carregando códigos…"
        emptyText="Nenhum código encontrado."
        rowActions={(row) => (
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={ghostButtonClass} onClick={()=>void showUsage(row)}>Detalhe</button>
            <button type="button" className={ghostButtonClass} onClick={()=>prepareRules(row,false)}>Editar regras</button>
            <button type="button" className={ghostButtonClass} onClick={()=>prepareRules(row,true)}>Duplicar</button>
            <button type="button" className={ghostButtonClass} onClick={()=>setRetiring({row,mode:'archive'})}>Arquivar</button>
            <button type="button" className={ghostButtonClass} onClick={()=>setRetiring({row,mode:'delete'})}>Excluir</button>
            {row.kind === 'coupon' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => editEligibility(row)}
                className={`${ghostButtonClass} min-h-11 px-4`}
              >
                Editar elegibilidade
              </button>
            )}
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
                <p className="font-mono text-sm font-semibold tracking-wider text-[#f2ca50] break-all">{row.code}</p>
                <p className="mt-0.5 text-xs text-[#76746a]">
                  {row.coupon_type ?? KIND_LABELS[row.kind] ?? row.kind} · {formatProducts(row.product_types)}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-3 py-1 text-xs ${STATE_CLASSES[row.state]}`}>
                {STATE_LABELS[row.state]}
              </span>
            </div>
            <p className="text-sm text-[#e5e2e1]">{benefit(row)}</p>
            {row.new_customers_only && <p className="text-xs text-[#a0a0a0]">Somente novos clientes</p>}
            {row.note && <p className="text-xs text-[#76746a] break-words">{row.note}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#76746a]">
              <span>Usos: {usesLabel(row)}</span>
              <span>{row.expires_at ? `Até ${formatDateTime(row.expires_at)}` : 'Sem validade'}</span>
            </div>
          </div>
        )}
      />

      <Pager
        page={page}
        perPage={result?.per_page ?? 20}
        total={result?.total ?? 0}
        loading={loading}
        onPage={(next) => void load(next, applied)}
      />

      <OpsConfirmDialog open={Boolean(retiring)} title={retiring?.row.code ?? ''}
        effect={retiring?.mode==='delete'?'O código será excluído. Se houver uso ou histórico legado, ele será arquivado.':'O código será arquivado e sairá de circulação.'}
        confirmLabel={retiring?.mode==='delete'?'Excluir':'Arquivar'} tone="danger" onCancel={()=>setRetiring(undefined)}
        onConfirm={()=>{if(retiring) void retire(retiring.row,retiring.mode);}}/>
      <OpsConfirmDialog
        open={Boolean(confirmRow)}
        title={
          confirmRow
            ? confirmRow.is_active
              ? `Desativar código ${confirmRow.code}?`
              : `Reativar código ${confirmRow.code}?`
            : ''
        }
        effect={
          confirmRow?.is_active
            ? 'O código deixa de valer no checkout.'
            : 'O código volta a valer no checkout.'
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
