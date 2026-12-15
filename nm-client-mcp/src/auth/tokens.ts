import { createHash } from 'node:crypto';
import { getClientMcpDbClient } from '../db/client.js';
import type { ClientPrincipal } from '../context.js';

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken.trim()).digest('hex').toLowerCase();
}

export type ClientAuthResult =
  | { ok: true; principal: ClientPrincipal }
  | { ok: false; error: string; status: number };

export async function authenticateClientToken(
  authHeader: string | null | undefined,
): Promise<ClientAuthResult> {
  if (!authHeader) {
    return { ok: false, error: 'Cabeçalho de autorização ausente', status: 401 };
  }

  const trimmed = authHeader.trim();
  if (!trimmed.startsWith('Bearer ')) {
    return { ok: false, error: 'Formato de autorização inválido (esperado Bearer <token>)', status: 401 };
  }

  const rawToken = trimmed.slice(7).trim();
  if (!rawToken) {
    return { ok: false, error: 'Token de cliente vazio', status: 401 };
  }

  // Opening or reconnecting an SSE transport is not a tool invocation.
  return checkAccess(hashToken(rawToken));
}

async function checkAccess(tokenHash: string): Promise<ClientAuthResult> {
  const auth = await verifyAccess(tokenHash, 0);
  if (auth.ok && auth.principal.remainingQuota === 0) {
    return { ok: false, error: 'Cota de uso excedida para este plano', status: 429 };
  }
  return auth;
}

function requireSession(session: ClientPrincipal, auth: ClientAuthResult): void {
  if (!auth.ok) throw new Error(auth.error);
  if (auth.principal.userId !== session.userId ||
      auth.principal.subscriptionId !== session.subscriptionId) {
    throw new Error('Vínculo da sessão alterado. Reconecte-se.');
  }
}

// Only for read-only tools. Never use this pattern for a paid or mutating operation.
// A second replica may also compute a result, but only the RPC winner can return it.
export async function withClientQuota<T>(session: ClientPrincipal, read: () => Promise<T>): Promise<T> {
  requireSession(session, await checkAccess(session.tokenHash));
  const result = await read();
  requireSession(session, await verifyAccess(session.tokenHash, 1));
  return result;
}

async function verifyAccess(tokenHash: string, cost: 0 | 1): Promise<ClientAuthResult> {
  try {
    const db = getClientMcpDbClient();
    const { data, error } = await db.rpc('verify_client_access', {
      p_token_hash: tokenHash,
      p_cost: cost,
    });

    if (error) {
      return { ok: false, error: 'Erro na verificação de acesso', status: 500 };
    }

    const res = typeof data === 'string' ? JSON.parse(data) : data;
    if (res?.ok === false) {
      const errMessage = res?.error ?? 'Acesso não autorizado ou cota excedida';
      const status = errMessage.includes('Cota') ? 429 : 403;
      return { ok: false, error: errMessage, status };
    }

    if (res?.ok !== true || typeof res.user_id !== 'string' || !res.user_id ||
        !Number.isSafeInteger(res.remaining_quota) || res.remaining_quota < 0) {
      return { ok: false, error: 'Resposta inválida na verificação de acesso', status: 500 };
    }

    return {
      ok: true,
      principal: {
        tokenHash,
        userId: res.user_id,
        subscriptionId: res.subscription_id,
        remainingQuota: res.remaining_quota,
      },
    };
  } catch {
    return { ok: false, error: 'Falha interna de autenticação', status: 500 };
  }
}
