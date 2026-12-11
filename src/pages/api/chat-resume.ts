import { reportRouteError } from '../../sentry/fluxo';
import type { APIRoute } from 'astro';
import { hasActiveSubscription } from '../../backend/db/subscriptions';
import { supabase } from '../../backend/db/supabase';

export interface ChatResumeChoice {
  id: string;
  analysis_id: string | null;
  chosen_signature: string | null;
  source: 'card_pdf' | 'paywall_free' | null;
  pdf_generated: boolean;
}

export interface ChatResumeResponse {
  paid: boolean;
  choice?: ChatResumeChoice;
  choiceUnavailable?: boolean;
}

function json(body: object, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/**
 * Retomada pós-pagamento do chat Nome Social.
 * Só devolve paid: true e choice quando o servidor confirma assinatura ativa de nome_social.
 */
export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) {
    return json({ error: 'Não autenticado' }, 401);
  }

  try {
    const active = await hasActiveSubscription(user.id, 'nome_social', { throwOnReadError: true });
    if (!active) {
      return json({ paid: false });
    }

    const { data: row, error } = await supabase
      .from('chat_checkout_choices')
      .select('id, analysis_id, chosen_signature, source, pdf_generated_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      reportRouteError('painel_analise', new Error('chat_resume_choice_unavailable'), { rota: 'chat-resume' });
      // A assinatura já foi confirmada. Não revoga o acesso por falha na escolha.
      return json({ paid: true, choiceUnavailable: true });
    }

    if (!row) {
      return json({ paid: true });
    }

    const source =
      row.source === 'card_pdf' || row.source === 'paywall_free' ? row.source : null;

    return json({
      paid: true,
      choice: {
        id: row.id as string,
        analysis_id: (row.analysis_id as string | null) ?? null,
        chosen_signature: (row.chosen_signature as string | null) ?? null,
        source,
        pdf_generated: Boolean(row.pdf_generated_at),
      },
    });
  } catch {
    reportRouteError('painel_analise', new Error('chat_resume_access_unavailable'), { rota: 'chat-resume' });
    return json({ error: 'Falha ao verificar retomada', code: 'access_verification_unavailable' }, 503);
  }
};
