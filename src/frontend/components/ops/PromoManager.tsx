import { useState } from 'react';
import { AccessCodesPanel } from './AccessCodesPanel';
import { PromotionsPanel } from './PromotionsPanel';
import { ProductPricesPanel } from './ProductPricesPanel';
import { OpsTabs, type OpsTabItem } from './ui/OpsTabs';

type TabId = 'prices' | 'promotions' | 'codes';

const TABS: Array<OpsTabItem<TabId>> = [
  { id: 'prices', label: 'Preços base' },
  { id: 'promotions', label: 'Promoções' },
  { id: 'codes', label: 'Códigos de acesso' },
];

export function PromoManager() {
  const [tab, setTab] = useState<TabId>('prices');

  return (
    <div className="space-y-8">
      <p className="max-w-2xl text-sm leading-relaxed text-[#76746a]">
        Registro da equipe. Criar, listar e desativar acontece só aqui, pelo servidor. Promoções ativas
        e cupons passam a valer na landing e no checkout.
      </p>

      <OpsTabs tabs={TABS} activeId={tab} onChange={setTab} ariaLabel="Promoções e códigos" />

      {tab === 'prices' ? (
        <ProductPricesPanel />
      ) : tab === 'promotions' ? (
        <PromotionsPanel />
      ) : (
        <AccessCodesPanel />
      )}
    </div>
  );
}
