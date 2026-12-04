/**
 * Saída de rede por proxy do ambiente (Claude Code na nuvem).
 *
 * Nas sessões do claude.ai/code, a internet só é alcançada pelo proxy de HTTPS,
 * que injeta as chaves de TESTE nos cabeçalhos. Com `NODE_USE_ENV_PROXY=1`, o
 * `fetch` nativo do Node passa pelo proxy; os SDKs que usam `node-fetch` ou um
 * `https.Agent` próprio (Groq, OpenAI, Anthropic, Stripe) não passam, e a
 * requisição sai sem a chave.
 *
 * Em produção a variável não existe: os SDKs seguem com o cliente padrão.
 * Detalhe: docs/devops/ambiente-claude-nuvem.md
 */
export function usaProxyDoAmbiente(): boolean {
  return (
    process.env.NODE_USE_ENV_PROXY === '1' &&
    Boolean(process.env.HTTPS_PROXY || process.env.https_proxy)
  );
}

/** Opção `fetch` para SDKs no estilo OpenAI (groq-sdk, openai, @anthropic-ai/sdk). */
export function opcoesFetchDoAmbiente(): { fetch?: typeof fetch } {
  return usaProxyDoAmbiente() ? { fetch: globalThis.fetch } : {};
}
