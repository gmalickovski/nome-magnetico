/**
 * DEV-362 · Rotas do servidor que mostram, calculam ou gravam textos da numerologia. O middleware
 * atualiza os textos antes delas. Rota nova desse tipo entra nesta lista.
 */
const APIS_COM_TEXTOS = new Set([
  'analyze',
  'analyze-live',
  'artistic-names',
  'baby-names',
  'calcular-numero',
  'chat-reading-summary',
  'chat-resume',
  'decide-live',
  'evaluate-name',
  'recalculate-v3',
  'regenerate-suggestions',
  'teste-bloqueio',
]);

export function rotaUsaTextos(pathname: string): boolean {
  if (pathname === '/app' || pathname.startsWith('/app/')) return true;
  const api = /^\/api\/([a-z0-9-]+)\/?$/.exec(pathname)?.[1];
  return api !== undefined && APIS_COM_TEXTOS.has(api);
}
