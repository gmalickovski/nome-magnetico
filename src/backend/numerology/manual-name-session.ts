import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { NOME_SOCIAL_MAX_MANUAIS, normalizarChaveNome, validarNomeManual } from '../../shared/nome-social/manual-name-limits';
import type { CandidateSuggestion } from '../../frontend/components/app/chat/chat-types';
import { readServerEnv } from '../env/runtime';

export interface ManualNameContext {
  nomeNascimento: string;
  dataNascimento: string;
  areaFoco: string | null;
  ondeAssinaRaw: string[];
  analysisId?: string;
}
export interface ManualNameSession {
  owner: string;
  chatKey: string;
  context: ManualNameContext;
  expiresAt: number;
  /** Chaves dos nomes já avaliados nesta sessão (contam na cota de 5). */
  results: Set<string>;
}
export class ManualNameSessionError extends Error {
  constructor(public code: 'expired' | 'limit' | 'invalid') { super(code); }
}

interface TokenPayload {
  v: 1;
  /** Titular (user id). */
  o: string;
  /** Chave do chat. */
  k: string;
  c: ManualNameContext;
  /** Expira em (ms). */
  e: number;
  /** Nomes avaliados (chave normalizada). */
  r: string[];
}

export const MANUAL_NAME_TOKEN_MAX_LENGTH = 4096;

let processSecret: string | null = null;

/**
 * Segredo do token. Os dois processos do pm2 (cluster) leem o mesmo `.env`, então o token
 * criado num processo vale no outro. A chave de origem nunca assina direto: deriva por HMAC.
 * Sem nenhuma variável (dev sem `.env`), cai num segredo do processo: o comportamento antigo.
 */
export function resolveManualNameSessionSecret(): string {
  const base =
    readServerEnv('MANUAL_NAME_SESSION_SECRET') ??
    readServerEnv('INTERNAL_HMAC_SECRET') ??
    readServerEnv('INTERNAL_API_SECRET') ??
    readServerEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (base) return createHmac('sha256', base).update('nm:manual-name-session:v1').digest('hex');
  processSecret ??= randomBytes(32).toString('hex');
  return processSecret;
}

function b64url(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64url');
}

/**
 * DEV-421 (teste do Farofa, 07/12/2026): a sessão ficava num Map em memória e o pm2 roda
 * 2 processos em cluster. O `start` caía num processo e o `evaluate` no outro, que respondia
 * "sessão expirada". Agora a sessão é um token assinado (HMAC) que o cliente guarda e devolve:
 * qualquer processo valida, inclusive depois de reinício ou deploy.
 *
 * Cada avaliação devolve um token novo com o nome somado à lista. Reusar um token antigo
 * recupera cota já gasta, o que só refaz um cálculo local (sem IA e sem banco).
 */
export class ManualNameSessions {
  constructor(
    private now = () => Date.now(),
    private ttl = 24 * 60 * 60 * 1000,
    private secret: () => string = resolveManualNameSessionSecret,
  ) {}

  private sign(payload: TokenPayload): string {
    const body = b64url(JSON.stringify(payload));
    const sig = createHmac('sha256', this.secret()).update(body).digest('base64url');
    return `${body}.${sig}`;
  }

  private verify(token: string): TokenPayload | null {
    if (typeof token !== 'string' || token.length > MANUAL_NAME_TOKEN_MAX_LENGTH) return null;
    const [body, sig, extra] = token.split('.');
    if (!body || !sig || extra !== undefined) return null;
    const expected = createHmac('sha256', this.secret()).update(body).digest();
    let given: Buffer;
    try { given = Buffer.from(sig, 'base64url'); } catch { return null; }
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    try {
      const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
      if (p?.v !== 1 || typeof p.o !== 'string' || typeof p.k !== 'string' || !Number.isFinite(p.e) || !Array.isArray(p.r) || !p.c) return null;
      return p;
    } catch {
      return null;
    }
  }

  start(owner: string, chatKey: string, context: ManualNameContext): string {
    return this.sign({ v: 1, o: owner, k: chatKey, c: context, e: this.now() + this.ttl, r: [] });
  }

  get(owner: string, token: string): ManualNameSession {
    const p = this.verify(token);
    if (!p || p.o !== owner || p.e <= this.now()) throw new ManualNameSessionError('expired');
    return { owner: p.o, chatKey: p.k, context: p.c, expiresAt: p.e, results: new Set(p.r) };
  }

  /**
   * Avalia um nome digitado. Nome repetido (já avaliado ou já na comparação) não consome cota.
   * Se `calculate` lançar erro, nada muda e o token continua o mesmo.
   */
  evaluate(
    owner: string,
    token: string,
    nome: string,
    calculate: (context: ManualNameContext) => CandidateSuggestion,
    existentes: Iterable<string> = [],
  ) {
    const s = this.get(owner, token);
    if (validarNomeManual(nome)) throw new ManualNameSessionError('invalid');
    const key = normalizarChaveNome(nome);
    const naComparacao = new Set(Array.from(existentes, normalizarChaveNome));
    if (s.results.has(key)) {
      return { duplicata: true, chave: key, candidate: calculate(s.context), used: s.results.size, sessionId: token };
    }
    if (naComparacao.has(key)) {
      return { duplicata: true, chave: key, candidate: undefined, used: s.results.size, sessionId: token };
    }
    if (s.results.size >= NOME_SOCIAL_MAX_MANUAIS) throw new ManualNameSessionError('limit');
    const candidate = calculate(s.context);
    const results = [...s.results, key];
    const sessionId = this.sign({ v: 1, o: s.owner, k: s.chatKey, c: s.context, e: s.expiresAt, r: results });
    return { duplicata: false, chave: key, candidate, used: results.length, sessionId };
  }
}

export const manualNameSessions = new ManualNameSessions();
