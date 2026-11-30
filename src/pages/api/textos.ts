import type { APIRoute } from 'astro';
import { z } from 'zod';
import { hasActiveSubscription } from '../../backend/db/subscriptions';
import { atualizarTextos, linhasAtuais } from '../../backend/textos/textos-service';
import { montarPacotePainel } from '../../backend/textos/pacote-painel';
import { PUBLICOS_PAINEL, type PublicoPainel } from '../../backend/textos/tipos';

// DEV-362: o pedido leva só o público. Nomes, datas e números não saem do navegador.
const querySchema = z.object({ publico: z.enum(PUBLICOS_PAINEL) }).strict();

/** Assinaturas que liberam o texto completo. A estrela e os triângulos aparecem em todos os produtos. */
const PRODUTOS_COM_ACESSO: Record<PublicoPainel, Array<'nome_social' | 'nome_bebe' | 'nome_empresa'>> = {
  geral: ['nome_social', 'nome_bebe', 'nome_empresa'],
  bebe: ['nome_social', 'nome_bebe'],
  artistico: ['nome_social'],
};

function json(body: object, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
  });
}

export const GET: APIRoute = async ({ url, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Não autenticado' }, 401);

  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return json({ error: 'Parâmetros inválidos' }, 400);
  const { publico } = parsed.data;

  const { versao } = await atualizarTextos();
  let acessoCompleto = false;
  try {
    for (const produto of PRODUTOS_COM_ACESSO[publico]) {
      if (await hasActiveSubscription(user.id, produto)) {
        acessoCompleto = true;
        break;
      }
    }
  } catch (err) {
    console.error('[api/textos] falha ao verificar acesso', (err as Error).message);
  }

  return json({ versao, linhas: montarPacotePainel(linhasAtuais(), publico, acessoCompleto) });
};
