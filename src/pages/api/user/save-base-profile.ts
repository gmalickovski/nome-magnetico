import { reportRouteError } from '../../../sentry/fluxo';
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { createUserClient } from '@/backend/db/supabase';
import { parseIsoBirthDate } from '@/backend/public-free-analysis/birth-date';

const RequestSchema = z.object({
  birth_name: z.string().trim().min(2, 'Nome curto demais').max(150, 'Nome longo demais'),
  birth_date: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, 'Data no formato DD/MM/AAAA'),
  gender: z.enum(['Masculino', 'Feminino', 'Neutro']).optional(),
});

const AccountSchema = z.object({
  nome: z.string().min(1, 'Nome obrigatorio').max(120, 'Nome longo demais'),
  phone: z.string().max(40, 'Telefone longo demais').optional().or(z.literal('')),
});

function dbDateToInput(dbDate: string | null): string {
  if (!dbDate) return '';
  const parts = dbDate.split('-');
  if (parts.length !== 3) return '';
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function inputDateToDb(inputDate: string): string {
  const parts = inputDate.split('/');
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

export const GET: APIRoute = async ({ locals }) => {
  const { user, accessToken } = locals as any;

  if (!user || !accessToken) {
    return json({ error: 'Nao autorizado' }, 401);
  }

  const supabase = createUserClient(accessToken);
  const { data, error } = await supabase
    .from('profiles')
    .select('nome, email, phone, birth_name, birth_date, gender, email_verified_at')
    .eq('id', user.id)
    .single();

  if (error) {
    console.error('[api/user/save-base-profile] GET error:', error);
    reportRouteError('conta', error, { rota: 'user/save-base-profile' });
    return json({ error: 'Erro ao carregar perfil' }, 500);
  }

  return json({
    profile: {
      nome: data?.nome ?? '',
      email: data?.email ?? user.email ?? '',
      phone: data?.phone ?? '',
      birth_name: data?.birth_name ?? '',
      birth_date: dbDateToInput(data?.birth_date ?? null),
      gender: data?.gender ?? '',
      email_verified_at: data?.email_verified_at ?? null,
    },
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const { user, accessToken } = locals as any;

  if (!user || !accessToken) {
    return json({ error: 'Nao autorizado' }, 401);
  }

  let body: z.infer<typeof RequestSchema>;
  try {
    body = RequestSchema.parse(await request.json());
  } catch {
    return json({ error: 'Dados invalidos' }, 400);
  }

  const birthDate = parseIsoBirthDate(inputDateToDb(body.birth_date));
  if (!birthDate.ok) return json({ error: 'Data de nascimento inválida' }, 400);

  const supabase = createUserClient(accessToken);
  const updates: Record<string, string> = {
    birth_name: body.birth_name.trim(),
    birth_date: birthDate.isoDate,
    updated_at: new Date().toISOString(),
  };

  if (body.gender) {
    updates.gender = body.gender;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id)
    .select('id')
    .maybeSingle();

  if (error) {
    console.error('[api/user/save-base-profile] Error:', error);
    reportRouteError('conta', error, { rota: 'user/save-base-profile' });
    return json({ error: 'Erro ao salvar perfil' }, 500);
  }

  if (!data) return json({ error: 'Perfil não encontrado' }, 404);
  return json({ success: true });
};

export const PATCH: APIRoute = async ({ request, locals }) => {
  const { user, accessToken } = locals as any;

  if (!user || !accessToken) {
    return json({ error: 'Nao autorizado' }, 401);
  }

  let body: z.infer<typeof AccountSchema>;
  try {
    body = AccountSchema.parse(await request.json());
  } catch {
    return json({ error: 'Dados invalidos' }, 400);
  }

  const supabase = createUserClient(accessToken);
  const { error } = await supabase
    .from('profiles')
    .update({
      nome: body.nome.trim(),
      phone: body.phone?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id);

  if (error) {
    console.error('[api/user/save-base-profile] PATCH error:', error);
    reportRouteError('conta', error, { rota: 'user/save-base-profile' });
    return json({ error: 'Erro ao salvar cadastro' }, 500);
  }

  return json({ success: true });
};

function json(body: object, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
