import React, { useState, useEffect } from 'react';
import { track, trackBeginCheckout } from '../../lib/analytics';
import { hasCheckoutPrice, PUBLIC_OFFER_PATH } from '../../lib/public-checkout';
import type { PriceInfo, ActivePromotion } from '../../../backend/payments/prices';
import { Price, priceInfoToPriceProps } from '../ui/Price';
import { CheckoutModal } from '../purchase/CheckoutModal';
import { checkoutFailureMessage, isCheckoutEmailNotConfirmed, postCreateCheckoutWithPriceConfirm } from '../../lib/checkout-api';
import { EmailConfirmationPrompt } from '../app/EmailConfirmationPrompt';
import type { SellableProductType } from '../../../shared/product-labels';
import {
  landingSectionShellClass,
  landingSectionSpacingClass,
  landingTouchTargetClass,
} from './LandingSectionIntro';
import { getRevealItemProps, useLandingSectionReveal } from './useLandingSectionReveal';

export interface StripePrices {
  nome_social: string;
}

type ProductType = SellableProductType;

const PRICE_UNAVAILABLE: PriceInfo = { cents: 0, formatted: 'Indisponível', hasDiscount: false };

const NOME_SOCIAL_DELIVERABLES = [
  'escolha um caminho no chat: Meu nome atual, Nome Artístico ou Nome do Bebê',
  '3 sugestões sem bloqueios, mais 6 quando quiser, cada uma com nota de 0 a 100',
  'teste até 5 nomes seus, com o mesmo cálculo aplicado a todos eles',
  'leituras e orientações de acordo com o caminho escolhido',
  'PDF do seu caminho, com guia para começar a usar o nome',
] as const;

function promotionAppliesToProduct(
  promotion: ActivePromotion | null | undefined,
  productType: ProductType,
): boolean {
  const products = String(promotion?.productType ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return products.length === 0 || products.includes(productType);
}

function displayPrice(
  priceInfo: PriceInfo,
  promotion: ActivePromotion | null | undefined,
  productId: ProductType,
): string {
  const applies = promotionAppliesToProduct(promotion, productId);
  if (promotion && applies && priceInfo.hasDiscount && priceInfo.discountedFormatted) {
    return priceInfo.discountedFormatted;
  }
  return priceInfo.baseFormatted ?? priceInfo.formatted;
}

interface PricingSectionProps {
  /** @deprecated use hqPrices instead */
  stripePrices?: StripePrices;
  hqPrices?: Record<string, PriceInfo>;
  promotion?: ActivePromotion | null;
  isLoggedIn?: boolean;
  publicOfferHref?: string;
  offerContext?: 'social' | 'artistico' | 'bebe';
}

export function PricingSection({
  stripePrices,
  hqPrices,
  promotion,
  isLoggedIn = false,
  publicOfferHref = `${PUBLIC_OFFER_PATH}#oferta`,
  offerContext,
}: PricingSectionProps) {
  const [checkoutProduct, setCheckoutProduct] = useState<ProductType | null>(null);
  const [emailNotConfirmed, setEmailNotConfirmed] = useState(false);
  const reveal = useLandingSectionReveal();

  useEffect(() => {
    const el = document.getElementById('precos');
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          track('pricing_view', { produto: 'nome_social' });
          observer.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    const params = new URLSearchParams(window.location.search);
    const product = params.get('checkout') as ProductType | null;
    if (product === 'nome_social' && hasCheckoutPrice(resolvedPrices[product]?.cents)) {
      const priceInfo = resolvedPrices[product] ?? PRICE_UNAVAILABLE;
      track('checkout_start', {
        produto: product,
        preco: priceInfo.cents / 100,
        promocao: promotion?.name ?? null,
        origem: 'pricing_section_auto_open',
      });
      setCheckoutProduct(product);
      params.delete('checkout');
      window.history.replaceState(
        {},
        '',
        window.location.pathname + (params.toString() ? '?' + params.toString() : ''),
      );
    }
  }, []);

  const resolvedPrices: Record<string, PriceInfo> = hqPrices ?? (
    stripePrices
      ? {
          nome_social: { cents: 0, formatted: stripePrices.nome_social, hasDiscount: false },
        }
      : {}
  );

  const planId: ProductType = 'nome_social';
  const priceInfo = resolvedPrices[planId] ?? PRICE_UNAVAILABLE;
  const priceUnavailableOnHq = !hasCheckoutPrice(resolvedPrices[planId]?.cents);
  const offerTitle = offerContext === 'artistico' ? 'Análise Completa · Nome Artístico'
    : offerContext === 'bebe' ? 'Análise Completa · Nome do Bebê'
    : offerContext === 'social' ? 'Análise Completa · Meu nome atual' : 'Análise Completa Nome Magnético';
  const priceProps = priceInfoToPriceProps(planId, {
    formatted: displayPrice(priceInfo, promotion, planId),
    discountedFormatted: promotion && promotionAppliesToProduct(promotion, planId) && priceInfo.hasDiscount ? priceInfo.discountedFormatted : undefined,
    hasDiscount: Boolean(promotion && promotionAppliesToProduct(promotion, planId) && priceInfo.hasDiscount),
    validUntilLabel: priceInfo.validUntilLabel,
    baseFormatted: priceInfo.baseFormatted,
  });

  function handleBuy() {
    track('checkout_start', {
      produto: planId,
      preco: priceInfo.cents / 100,
      promocao: promotion?.name ?? null,
      origem: 'pricing_section',
      authenticated: isLoggedIn,
    });
    if (isLoggedIn && !priceUnavailableOnHq) setCheckoutProduct(planId);
  }

  async function handleTriggerCard(type: ProductType, couponCode: string | undefined, finalCents: number) {
    try {
      const info = resolvedPrices[type] ?? PRICE_UNAVAILABLE;
      track('checkout_redirect_start', {
        produto: type,
        preco: info.cents / 100,
        promocao: promotion?.name ?? null,
        codigo_cupom: couponCode,
        origem: 'pricing_section',
      });
      trackBeginCheckout({
        value: Number((info.cents / 100).toFixed(2)),
        currency: 'BRL',
        payment_method: 'stripe',
      });
      const result = await postCreateCheckoutWithPriceConfirm(
        {
          product_type: type,
          couponCode,
          expected_final_cents: finalCents,
        },
        (cents) => `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`,
      );
      if (!result.ok) {
        if ('alreadyActive' in result && result.alreadyActive) {
          window.location.href = result.redirectUrl ?? '/app/analise/nome-social';
          return true;
        }
        if (isCheckoutEmailNotConfirmed(result)) {
          setEmailNotConfirmed(true);
          return;
        }
        throw new Error(checkoutFailureMessage(result));
      }
      if ('bypass' in result && result.bypass) {
        window.location.href = result.redirectUrl;
        return true;
      }
      if ('url' in result) {
        window.location.href = result.url;
        return true;
      }
    } catch (err) {
      track('checkout_failed', {
        produto: type,
        erro: err instanceof Error ? err.message : 'Erro ao criar checkout',
        origem: 'pricing_section',
      });
      console.error('[PricingSection] Erro ao criar checkout:', err);
      throw err;
    }
  }

  const cardReveal = getRevealItemProps(reveal.revealed, 100, reveal.reduceMotion);

  return (
    <section
      id="precos"
      ref={reveal.ref}
      className={`${landingSectionSpacingClass} bg-[#111111] overflow-x-hidden ${reveal.className}`}
    >
      <style>
        {`
          @keyframes nm-price-border-flow {
            0% {
              background-position: 0% 0%, 0% 50%;
            }
            50% {
              background-position: 0% 0%, 100% 50%;
            }
            100% {
              background-position: 0% 0%, 0% 50%;
            }
          }
          .nm-price-border {
            position: relative;
            border: 2px solid transparent;
            background-image:
              radial-gradient(ellipse at top, #1d1a0d 0%, #131313 65%),
              linear-gradient(
                115deg,
                rgba(140, 109, 22, 0.35) 0%,
                rgba(212, 175, 55, 0.85) 20%,
                rgba(245, 215, 110, 1) 38%,
                rgba(150, 118, 24, 0.4) 55%,
                rgba(212, 175, 55, 0.9) 75%,
                rgba(242, 202, 80, 1) 90%,
                rgba(140, 109, 22, 0.35) 100%
              );
            background-origin: padding-box, border-box;
            background-clip: padding-box, border-box;
            background-size: 100% 100%, 300% 300%;
            box-shadow: 0 30px 80px rgba(212, 175, 55, 0.15);
            animation: nm-price-border-flow 6s ease-in-out infinite;
          }
          @media (prefers-reduced-motion: reduce) {
            .nm-price-border {
              animation: none;
              border-color: rgba(212, 175, 55, 0.65);
            }
          }
        `}
      </style>
      <div className={landingSectionShellClass}>
        <div
          className={`mx-auto w-full max-w-xl lg:max-w-[980px] xl:max-w-[1060px] min-w-0 ${cardReveal.className}`}
          style={cardReveal.style}
        >
          <div className="nm-price-border rounded-3xl overflow-hidden px-6 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-11 xl:px-14 xl:py-12">
            {/* Glow topo dourado idêntico ao card da página de preços */}
            <div
              className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-64 h-1 rounded-full"
              style={{ background: 'linear-gradient(90deg, transparent, #D4AF37, transparent)' }}
              aria-hidden="true"
            />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-y-5 lg:gap-y-0 lg:gap-x-10 xl:gap-x-14 items-center text-center lg:text-left">
              {/* 1. Título: no topo no mobile (<1024px) | na direita no desktop widescreen (lg+) */}
              <div className="order-1 lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-1">
                <h3 className="nm-h3 lg:text-2xl xl:text-[1.65rem]">
                  {offerTitle}
                </h3>
              </div>

              {/* 2. Valor na esquerda no desktop widescreen (lg+) | abaixo do título no mobile (<1024px) */}
              <div className="order-2 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:row-span-3 flex flex-col items-center justify-center text-center lg:py-4 lg:px-4 h-full">
                {priceUnavailableOnHq
                  ? <p className="text-[#e5e2e1] text-sm">Preço temporariamente indisponível.</p>
                  : <Price {...priceProps} size="hero" className="text-center items-center" />}

                <div className="hidden lg:block mt-5 space-y-1.5">
                  <p className="text-[#e5e2e1] font-semibold text-sm leading-relaxed">
                    pagamento único, sem mensalidade.
                  </p>
                  <p className="text-gray-400 text-xs xl:text-sm leading-relaxed">
                    30 dias de acesso · Garantia de 7 dias
                  </p>
                </div>
              </div>

              {/* 3. Entregáveis: no meio no mobile (<1024px) | na direita abaixo do título no desktop (lg+) */}
              <div className="order-3 lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-2 lg:mt-4">
                <ul className="space-y-2 list-none p-0 m-0">
                  {NOME_SOCIAL_DELIVERABLES.map((item) => (
                    <li
                      key={item}
                      className="nm-body flex items-center justify-center lg:justify-start gap-2.5"
                    >
                      <span className="hidden lg:inline text-[#D4AF37] text-xs shrink-0 leading-none">
                        ✦
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 4. Termos de pagamento no mobile (<1024px): empilhados antes do botão */}
              <div className="order-4 lg:hidden space-y-1.5">
                <p className="text-[#e5e2e1] font-semibold text-sm leading-relaxed">
                  pagamento único, sem mensalidade.
                </p>
                <p className="text-gray-400 text-sm leading-relaxed">
                  30 dias de acesso · Garantia de 7 dias
                </p>
              </div>

              {/* 5. Botão de Ação: embaixo no mobile (<1024px) e embaixo na coluna direita no desktop (lg+) */}
              <div className="order-5 lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-3 lg:mt-7">
                {isLoggedIn && !priceUnavailableOnHq ? (
                  <button type="button" onClick={handleBuy} data-cta-id="pricing_nome_social" data-cta-position="precos"
                    className={`w-full ${landingTouchTargetClass} font-semibold px-8 py-3.5 rounded-full text-base bg-[#D4AF37] text-[#1A1A1A] hover:bg-[#f2ca50] shadow-lg shadow-[#D4AF37]/25`}>
                    Continuar para o checkout
                  </button>
                ) : (
                  <a href={publicOfferHref} data-cta-id="pricing_nome_social" data-cta-position="precos"
                    className={`inline-flex items-center justify-center w-full ${landingTouchTargetClass} font-semibold px-8 py-3.5 rounded-full text-base bg-[#D4AF37] text-[#1A1A1A] hover:bg-[#f2ca50] shadow-lg shadow-[#D4AF37]/25`}>
                    {priceUnavailableOnHq ? 'Consultar disponibilidade' : 'Ver preço e como começar'}
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {emailNotConfirmed && (
        <div className="fixed inset-0 z-[100002] flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/30 bg-slate-900 p-6 shadow-overlay">
            <EmailConfirmationPrompt />
            <button
              type="button"
              onClick={() => setEmailNotConfirmed(false)}
              className="mt-4 w-full rounded-full border border-[#D4AF37]/40 px-4 py-2 text-sm font-semibold text-[#D4AF37]"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {checkoutProduct && (
        <CheckoutModal
          productType={checkoutProduct}
          priceInfo={resolvedPrices[checkoutProduct] ?? PRICE_UNAVAILABLE}
          onClose={() => setCheckoutProduct(null)}
          onTriggerCard={handleTriggerCard}
        />
      )}
    </section>
  );
}
