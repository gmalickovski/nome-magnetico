import type { APIRoute } from 'astro';
import { supabase } from '../../../backend/db/supabase';
import { reportRouteError } from '../../../sentry/fluxo';
import { AUTH_ACCESS_COOKIE } from '../../../shared/auth-cookies';

const PAGE_SIZE = 500;
const MESSAGE_TICKET_BATCH = 50;
const ANALYSIS_FIELDS = [
  'id', 'user_id', 'product_type', 'nome_completo', 'data_nascimento',
  'numero_expressao', 'numero_destino', 'numero_motivacao', 'numero_missao',
  'numero_personalidade', 'arcano_regente', 'bloqueios', 'triangulo_vida',
  'triangulo_pessoal', 'triangulo_social', 'triangulo_destino', 'debitos_carmicos',
  'licoes_carmicas', 'tendencias_ocultas', 'arcanos_dominantes', 'frequencias_numeros',
  'nome_harmonizado', 'expressao_harmonizada', 'is_free', 'score', 'opt_in', 'opt_in_data',
  'analise_texto', 'status', 'score_version', 'score_v3', 'nivel', 'potencial',
  'score_detalhe', 'created_at', 'updated_at', 'completed_at',
].join(', ');
const SUBSCRIPTION_FIELDS = [
  'id', 'user_id', 'product_type', 'amount_paid', 'currency', 'starts_at', 'ends_at', 'created_at',
].join(', ');
const PRIVACY_CONTACT = 'privacidade@nomemagnetico.com.br';

function json(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
      ...headers,
    },
  });
}

async function readAll<Row>(
  readPage: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await readPage(from, from + PAGE_SIZE - 1);
    if (error || !data) throw new Error('Falha ao consultar dados da exportação');
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

export const GET: APIRoute = async ({ cookies }) => {
  try {
    const token = cookies.get(AUTH_ACCESS_COOKIE)?.value;
    if (!token) return json({ error: 'Não autorizado.' }, 401);

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return json({ error: 'Sessão inválida ou expirada.' }, 401);

    const [profile, analyses, subscriptions, tickets] = await Promise.all([
      supabase.from('profiles')
        .select('id, email, nome, created_at, updated_at').eq('id', user.id).maybeSingle(),
      readAll((from, to) => supabase.from('analyses')
        .select(ANALYSIS_FIELDS).eq('user_id', user.id)
        .order('created_at', { ascending: false }).order('id').range(from, to)),
      readAll((from, to) => supabase.from('subscriptions')
        .select(SUBSCRIPTION_FIELDS).eq('user_id', user.id)
        .order('created_at', { ascending: false }).order('id').range(from, to)),
      readAll((from, to) => supabase.from('support_tickets')
        .select('id, ticket_number, subject, status, created_at, updated_at, last_message_at')
        .eq('user_id', user.id).order('id').range(from, to)),
    ]);
    if (profile.error) throw new Error('Falha ao consultar o perfil na exportação');

    const messages = [];
    for (let offset = 0; offset < tickets.length; offset += MESSAGE_TICKET_BATCH) {
      const ids = tickets.slice(offset, offset + MESSAGE_TICKET_BATCH).map((ticket) => ticket.id);
      messages.push(...await readAll((from, to) => supabase.from('support_messages')
        .select('id, ticket_id, sender_type, channel, content, created_at')
        .in('ticket_id', ids).eq('visibility', 'public').eq('delivery_status', 'sent')
        .order('created_at').order('id').range(from, to)));
    }

    return json({
      exported_at: new Date().toISOString(),
      user: {
        id: user.id,
        email: user.email,
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at,
      },
      profile: profile.data,
      analyses,
      subscriptions,
      support: { tickets, messages },
      privacy_contact: PRIVACY_CONTACT,
    }, 200, {
      'Content-Disposition': `attachment; filename="dados-nome-magnetico-${user.id}.json"`,
    });
  } catch {
    reportRouteError('conta', new Error('Falha na exportação de dados'), { rota: 'user/export-data' });
    return json({ error: 'Não foi possível exportar os dados. Tente novamente.' }, 500);
  }
};
