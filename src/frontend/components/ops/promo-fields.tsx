import { PRODUCT_LABELS, PRODUCT_TYPES } from '../../../shared/product-labels';

export { fieldClass, primaryButtonClass, ghostButtonClass } from '../ui/controls';

export function ProductChips({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  function toggle(type: string) {
    onChange(value.includes(type) ? value.filter((item) => item !== type) : [...value, type]);
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Produtos">
        {PRODUCT_TYPES.map((type) => {
          const selected = value.includes(type);
          return (
            <button
              key={type}
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(type)}
              className={`min-h-11 rounded-full px-4 py-2 text-sm transition-colors duration-700 ${
                selected
                  ? 'bg-gradient-to-r from-[#bea5ff]/30 to-[#d7c6ff]/20 text-[#d7c6ff]'
                  : 'bg-[#0c0c0c] text-[#76746a] hover:text-[#e5e2e1]'
              }`}
            >
              {PRODUCT_LABELS[type]}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-[#76746a]">Sem seleção, vale para todos os produtos.</p>
    </div>
  );
}

export function Pager({
  page,
  perPage,
  total,
  loading,
  onPage,
}: {
  page: number;
  perPage: number;
  total: number;
  loading: boolean;
  onPage: (next: number) => void;
}) {
  const from = total === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-[#76746a]">
      <p>{total > 0 ? `${from}–${to} de ${total}` : ' '}</p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => onPage(page - 1)}
          className="min-h-11 rounded-full bg-[#1c1b1a] px-5 py-2 text-[#e5e2e1] disabled:opacity-40"
        >
          Anterior
        </button>
        <button
          type="button"
          disabled={page * perPage >= total || loading}
          onClick={() => onPage(page + 1)}
          className="min-h-11 rounded-full bg-[#1c1b1a] px-5 py-2 text-[#e5e2e1] disabled:opacity-40"
        >
          Próxima
        </button>
      </div>
    </div>
  );
}
