import { supabase } from '../db/supabase';
import { marked } from 'marked';
import type { FaqItemProps } from '../../frontend/components/landing/FAQSection';
import { memoize } from '../cache/memo';
import { OFFER_FAQ_SLUG, withCurrentOfferFaq } from '../../frontend/lib/public-checkout';

const ABOUT_FAQ_SLUG = 'o-que-e-nome-magnetico';
const ABOUT_FAQ_MARKDOWN = 'O **Nome Magnético** usa a numerologia cabalística para interpretar simbolicamente o seu nome e a sua data de nascimento. O **Triângulo da Vida** é a leitura principal: as sequências repetidas são chamadas de bloqueios dentro do método. No PDF completo, os triângulos Pessoal, Social e Destino aparecem como leituras complementares.\n\nA análise é uma ferramenta de autoconhecimento, não uma avaliação científica nem uma previsão.';

// Preserva links e slugs históricos das perguntas da vitrine.
function publicPathLabel(text: string): string {
  return text.replaceAll('Nome Social', 'caminho Meu nome atual');
}

const FAQ_TTL_MS = 10 * 60 * 1000; // 10 minutos em memória (DEV-212)
const FAQ_ERROR_TTL_MS = 30 * 1000; // 30 segundos em caso de falha/timeout (HOTFIX)

// Configura marked para FAQ (sem sanitização extra — conteúdo nosso)
marked.use({ gfm: true, breaks: false });

// Nome Empresarial segue fora da oferta. Itens de FAQ que ainda o citam ficam ocultos no site até o
// Marketing reescrever o texto no banco (a linha em faq_items não é alterada).
// DEV-351: o Nome do Bebê voltou como um dos três caminhos do chat, então "bebê" deixou de ser filtrado.
const RETIRED_PRODUCT_PATTERN =
  /nome\s+empresarial|nomes?\s+(d[aoe]s?\s+)?(sua\s+|uma\s+|minha\s+)?empresas?|nome_empresa/i;

interface GetFaqsOptions {
  featuredOnly?: boolean;
}

export async function getSupabaseFaqs(opts: GetFaqsOptions = {}): Promise<FaqItemProps[]> {
  const cacheKey = `faq:supabase:${opts.featuredOnly ? 'featured' : 'all'}`;
  return memoize(
    cacheKey,
    (items) => (!items || items.length === 0 ? FAQ_ERROR_TTL_MS : FAQ_TTL_MS),
    async () => {
      try {
        let query = supabase
          .from('faq_items')
          .select('id, slug, question, answer_markdown, order_index')
          .eq('is_active', true)
          .order('order_index', { ascending: true })
          .abortSignal(AbortSignal.timeout(2000));

        if (opts.featuredOnly) {
          query = query.eq('is_featured', true);
        }

        const { data, error } = await query;
        if (error) {
          console.warn('[faqs] leitura de FAQs falhou — usando fallback vazio:', error.message ?? error.code);
          return [];
        }
        if (!data?.length) return [];

        const items = data
          .map(item => ({
            ...item,
            // Substituições de apresentação por slug, sem alterar o conteúdo salvo.
            answer_markdown: item.slug === ABOUT_FAQ_SLUG ? ABOUT_FAQ_MARKDOWN : item.answer_markdown,
          }))
          .filter(item => item.slug === OFFER_FAQ_SLUG || !RETIRED_PRODUCT_PATTERN.test(`${item.question ?? ''} ${item.answer_markdown ?? ''}`))
          .map(item => ({
            id: item.id,
            slug: item.slug,
            question: publicPathLabel(item.question ?? ''),
            answer: '',
            answer_html: item.slug === OFFER_FAQ_SLUG ? '' : marked.parse(publicPathLabel(item.answer_markdown ?? '')) as string,
          }));
        // A home e a página de FAQ completam o preço a partir da cotação que já carregam.
        // As demais superfícies mostram a resposta sem valor, com link para a oferta vigente.
        return withCurrentOfferFaq(items, undefined);
      } catch (err) {
        console.warn('[faqs] timeout/erro na leitura de FAQs — usando fallback vazio:', err);
        return [];
      }
    },
  );
}
