import type { APIRoute } from 'astro';
import { z } from 'zod';
import { supabase } from '@/backend/db/supabase';
import { analisarNomeSocial } from '@/backend/numerology/products/nome-social';
import { calcularTodosTriangulos } from '@/backend/numerology/triangle';
import { reportRouteError } from '../../../sentry/fluxo';

const RequestSchema = z.object({
  nome_nascimento: z.string().min(2),
  data_nascimento: z.string().optional().or(z.literal('')),
  nomes_candidatos: z.array(z.string().min(2)).optional(),
  genero_preferido: z.string().optional(),
});

function json(body: object, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const POST: APIRoute = async ({ request, locals }) => {
  const user = (locals as any).user;
  if (!user) {
    return json({ error: 'Não autorizado' }, 401);
  }

  // Verificar se o usuário é administrador
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.role !== 'admin') {
    return json({ error: 'Acesso restrito para administradores' }, 403);
  }

  let body: z.infer<typeof RequestSchema>;
  try {
    body = RequestSchema.parse(await request.json());
  } catch (err: any) {
    return json({ error: 'Dados inválidos', details: err?.errors }, 400);
  }

  try {
    let bdDataStr = '';
    if (body.data_nascimento && body.data_nascimento.includes('-')) {
      const partes = body.data_nascimento.split('-');
      bdDataStr = `${partes[2]}/${partes[1]}/${partes[0]}`;
    } else {
      bdDataStr = body.data_nascimento || '';
    }

    // Calcula o Nome de Nascimento
    const analiseNascimento = analisarNomeSocial(body.nome_nascimento, bdDataStr);
    const triangulosNascimento = calcularTodosTriangulos(body.nome_nascimento, bdDataStr);

    const analiseEnriquecida = {
      ...analiseNascimento,
      triangulos: triangulosNascimento,
    };

    // Calcula os candidatos do usuário digitados no formulário (sem gerar sugestões automáticas do sistema em tempo real)
    const candidatosEnriquecidos = (body.nomes_candidatos || [])
      .map(cand => {
        const analise = analisarNomeSocial(cand, bdDataStr, 'usuario');
        const triangulos = calcularTodosTriangulos(cand, bdDataStr);
        return {
          ...analise,
          triangulos,
        };
      });

    // Ordena os candidatos digitados por score decrescente
    candidatosEnriquecidos.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

    // O melhor nome é o candidato com melhor score, ou o próprio nome de nascimento se não houver candidatos
    const melhorNome = candidatosEnriquecidos[0] || analiseEnriquecida;

    // Retorna nascimento primeiro, seguido dos candidatos ordenados
    const nomesCandidatos = [analiseEnriquecida, ...candidatosEnriquecidos];

    return json({
      nomeNascimento: body.nome_nascimento,
      dataNascimento: bdDataStr,
      destino: analiseNascimento.destino,
      nomesCandidatos,
      melhorNome,
      top3: [],
    });
  } catch (error: any) {
    console.error('[analyze-social-live] Erro:', error);
    reportRouteError('ops', error, { rota: '/api/admin/analyze-social-live', status: 500 });
    return json({ error: 'Erro de cálculo interno', detail: error?.message }, 500);
  }
};
