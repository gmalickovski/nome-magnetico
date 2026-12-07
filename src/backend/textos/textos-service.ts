/**
 * DEV-362 · Lê os textos publicados e mantém os mapas do servidor em dia.
 * Mesmo padrão do glossário (DEV-307): cache de 10 minutos; se o banco falhar, valem os últimos
 * textos lidos ou, sem leitura anterior, os do código. Chamar antes de montar PDF ou página.
 */
import { createHash } from 'node:crypto';
import { invalidate, memoize } from '../cache/memo';
import { aplicarTextos } from './aplicar-textos';
import { idTexto, type TextoNumerologia } from './tipos';

export { comTextosAtuais } from './aplicar-textos';

const CHAVE_CACHE = 'textos:numerologia';
const TTL_MS = 10 * 60 * 1000;
const TTL_ERRO_MS = 30 * 1000;
const LIMITE_LEITURA_MS = 3000;
const PAGINA = 500;

export interface EstadoTextos {
  /** `codigo` enquanto o banco não tiver sido lido neste processo. */
  fonte: 'banco' | 'codigo';
  /** Muda quando algum texto aplicado muda; entra na chave do cache de PDF. */
  versao: string;
  aplicados: number;
  falhou: boolean;
}

let ultimo: Omit<EstadoTextos, 'falhou'> = { fonte: 'codigo', versao: 'codigo', aplicados: 0 };
let geracao = 0;
let ultimasLinhas: TextoNumerologia[] = [];

/** Linhas publicadas aplicadas por último; vazio enquanto vale o texto do código. */
export function linhasAtuais(): TextoNumerologia[] {
  return ultimasLinhas;
}

export async function lerTextosPublicados(): Promise<TextoNumerologia[]> {
  // Carregado só na leitura: sem banco (testes, scripts), a falha cai na reserva do código.
  const { getSupabaseAdmin } = await import('../db/supabase');
  const banco = getSupabaseAdmin();
  const sinal = AbortSignal.timeout(LIMITE_LEITURA_MS);
  const linhas: TextoNumerologia[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await banco
      .from('textos_numerologia')
      .select('categoria, chave, publico, titulo, resumo, texto, blocos')
      .eq('publicado', true)
      .order('categoria')
      .order('chave')
      .order('publico')
      .range(de, de + PAGINA - 1)
      .abortSignal(sinal);
    if (error) throw new Error(error.message);
    linhas.push(...((data ?? []) as TextoNumerologia[]));
    if ((data?.length ?? 0) < PAGINA) return linhas;
  }
}

export async function atualizarTextos(
  ler: () => Promise<TextoNumerologia[]> = lerTextosPublicados,
): Promise<EstadoTextos> {
  const leitura = geracao;
  const chave = CHAVE_CACHE + leitura;
  const resultado = await memoize<EstadoTextos>(
    chave,
    (r) => (r.falhou ? TTL_ERRO_MS : TTL_MS),
    async () => {
      try {
        const linhas = await ler();
        if (leitura !== geracao) return { ...ultimo, falhou: false };
        const { aplicados, ignorados } = aplicarTextos(linhas);
        if (ignorados.length) {
          console.warn(`[textos] ${ignorados.length} linha(s) ignorada(s): ${ignorados.slice(0, 5).join(' | ')}`);
        }
        const versao = createHash('sha1')
          .update(JSON.stringify([...linhas].sort((a, b) => idTexto(a).localeCompare(idTexto(b)))))
          .digest('hex')
          .slice(0, 12);
        ultimo = { fonte: 'banco', versao, aplicados };
        ultimasLinhas = linhas;
        return { ...ultimo, falhou: false };
      } catch (err) {
        console.warn(`[textos] leitura falhou, seguindo com ${ultimo.fonte}: ${(err as Error).message}`);
        return { ...ultimo, falhou: true };
      }
    },
  );
  if (leitura === geracao) return resultado;
  // Uma leitura iniciada antes da edição não pode repor os textos retirados.
  invalidate(chave);
  return atualizarTextos(ler);
}

/** Para o admin (fase 5) e testes: a próxima chamada lê o banco de novo. */
export function invalidarTextos(): void {
  invalidate(CHAVE_CACHE + geracao);
  geracao++;
}
