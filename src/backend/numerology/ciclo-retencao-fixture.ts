// Somente a prévia local. Dados fechados e descartáveis, sem identificadores de conta.
import { createRequire } from 'node:module';
import { z } from 'zod';
import { abrirMes, type Coorte } from '../../shared/ciclo-fixture';

const sessoes = { a1: 'a', a2: 'a', b1: 'b' } as const;
const sessao = z.enum(['a1', 'a2', 'b1']);
export const comando = z.discriminatedUnion('acao', [
  z.object({ sessao, acao: z.enum(['consentir', 'recusar', 'expirar', 'revogar', 'restaurar']) }).strict(),
  z.object({
    sessao, acao: z.literal('abrir'), aceite: z.string().regex(/^(a1|a2|b1):\d+$/),
    mes: z.enum(['2026-12', '2027-01', '2027-02', '2027-03']),
    visivel: z.literal(true), consentido: z.literal(true),
  }).strict(),
]);
type Comando = z.infer<typeof comando>;
type Estado = {
  revisao: number; consentiu: number; direito: number; a1: number; a2: number; b1: number;
  primeira: string | null; segunda: string | null;
};
type Escopo = { sessionUserId: string | null; ownerId: string };
type Destino = (escopo: Escopo, ativo: boolean) => Promise<{ destination: unknown }>;

// O projeto ainda usa tipos Node 18. Carregar SQLite só ao executar o ensaio em Node 22.13+.
type Banco = {
  exec(sql: string): void; close(): void;
  prepare(sql: string): {
    get(...valores: string[]): Estado;
    run(...valores: (string | number | null)[]): void;
  };
};
function conectar(arquivo: string): Banco {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db: Banco = new DatabaseSync(arquivo);
  db.exec(`PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS amostra (
      pessoa TEXT PRIMARY KEY CHECK (pessoa IN ('a','b')),
      revisao INTEGER DEFAULT 0, consentiu INTEGER DEFAULT 0, direito INTEGER DEFAULT 1,
      a1 INTEGER DEFAULT 1, a2 INTEGER DEFAULT 1, b1 INTEGER DEFAULT 1,
      primeira TEXT, segunda TEXT
    );
    INSERT OR IGNORE INTO amostra (pessoa) VALUES ('a'), ('b');`);
  return db;
}

// A prévia injeta destinos simbólicos. O teste de contrato injeta resolveEntry de #386.
export async function executarFixture(arquivo: string, entrada: Comando, resolver: Destino) {
  const pessoa = sessoes[entrada.sessao];
  const db = conectar(arquivo);
  const ler = () => db.prepare('SELECT * FROM amostra WHERE pessoa = ?').get(pessoa);
  try {
    if (entrada.acao !== 'abrir') {
      const mudancas = {
        consentir: 'consentiu = 1',
        recusar: 'consentiu = 0, revisao = revisao + 1',
        expirar: { a1: 'a1 = 0', a2: 'a2 = 0', b1: 'b1 = 0' }[entrada.sessao] + ', revisao = revisao + 1',
        revogar: 'direito = 0, revisao = revisao + 1',
        restaurar: 'direito = 1, a1 = 1, a2 = 1, b1 = 1, consentiu = 0, revisao = revisao + 1',
      };
      db.prepare('UPDATE amostra SET ' + mudancas[entrada.acao] + ' WHERE pessoa = ?').run(pessoa);
      return { aceite: entrada.sessao + ':' + ler().revisao };
    }

    const estado = ler();
    const permite = (e: Estado) => entrada.sessao + ':' + e.revisao === entrada.aceite && e.consentiu === 1
      && e[entrada.sessao] === 1 && e.direito === 1;
    if (!estado.consentiu) return null;
    const sessionUserId = estado[entrada.sessao] ? pessoa : null;
    const acesso = await resolver({ sessionUserId, ownerId: pessoa }, !!estado.direito);
    if (acesso.destination !== 'ciclo') return null;

    // Sem await durante a transação. Revalidar inclusive se houve revogação durante o resolver.
    db.exec('BEGIN IMMEDIATE');
    // close() desfaz uma transação não confirmada.
    const atual = ler();
    if (!permite(atual)) return null;
    const anterior: Coorte = { primeira: atual.primeira ?? undefined, segunda: atual.segunda ?? undefined };
    const registro = abrirMes(anterior, entrada.mes, {
      abertura: true, autorizado: true, visivel: entrada.visivel, consentido: entrada.consentido,
    });
    if (registro !== anterior) {
      db.prepare('UPDATE amostra SET primeira = ?, segunda = ? WHERE pessoa = ?')
        .run(registro.primeira!, registro.segunda ?? null, pessoa);
    }
    db.exec('COMMIT');
    return { registro, novo: registro !== anterior };
  } finally {
    db.close();
  }
}
