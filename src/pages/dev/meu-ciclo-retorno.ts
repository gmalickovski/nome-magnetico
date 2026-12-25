import type { APIRoute } from 'astro';
import { comando, executarFixture } from '../../backend/numerology/ciclo-retencao-fixture';

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  if (!import.meta.env.DEV || process.env.NM_CICLO_PREVIEW !== '1'
    || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(clientAddress)
    || request.headers.get('origin') !== url.origin) {
    return new Response(null, { status: 404, headers });
  }
  const entrada = comando.safeParse(await request.json().catch(() => null));
  if (!entrada.success) return new Response(null, { status: 400, headers });
  const resultado = await executarFixture('.astro/dev-468.sqlite', entrada.data,
    async (escopo, ativo) => ({
      destination: escopo.sessionUserId && ativo ? 'ciclo' : 'denied',
    }));
  return Response.json(resultado, { status: resultado ? 200 : 403, headers });
};
