import { useState } from 'react';
import { opsFetch } from '../../ops/opsFetch';
import { reaisToCents } from '../../../shared/promo-format';
import { ghostButtonClass } from './promo-fields';

type Row = { label: string; base: number; min: number; final: number };
const money = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function DiscountPreview({
  kind,
  type,
  value,
  products,
}: {
  kind: 'coupon' | 'promotion';
  type: 'fixed' | 'percent';
  value: string;
  products: string[];
}) {
  const [result, setResult] = useState<{ key: string; rows: Row[]; error?: string }>();
  const key = JSON.stringify([kind, type, value, products]);
  async function preview() {
    const response = await opsFetch<{ preview: Row[] }>('/api/ops/discount-preview', {
      method: 'POST',
      body: {
        kind,
        discount_type: type,
        discount_value: type === 'fixed' ? reaisToCents(value) : Number(value),
        product_types: products,
      },
    });
    setResult(response.ok ? { key, rows: response.data.preview } : { key, rows: [], error: response.error });
  }
  return (
    <div>
      <button type="button" className={ghostButtonClass} onClick={() => void preview()}>
        Prévia de preço
      </button>
      {result?.key === key && (
        <div aria-live="polite">
          {result.error ??
            result.rows.map((row) => (
              <p key={row.label}>
                {row.label} · Base {money(row.base)} · Desconto {money(row.base - row.final)} · Piso{' '}
                {money(row.min)} · Final {money(row.final)}
              </p>
            ))}
        </div>
      )}
    </div>
  );
}
