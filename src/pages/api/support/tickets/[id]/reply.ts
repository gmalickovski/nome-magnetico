import type { APIRoute } from 'astro';

export const POST: APIRoute = ({ locals }) => {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!locals.user) {
    return Response.json({ error: 'Não autenticado.' }, { status: 401, headers });
  }

  return Response.json(
    { error: 'Para continuar o atendimento, responda ao e-mail da equipe.' },
    { status: 410, headers },
  );
};
