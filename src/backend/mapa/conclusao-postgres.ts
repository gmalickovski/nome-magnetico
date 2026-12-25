import type { Pedido, RepositorioConclusao, Retrato } from './conclusao';

// Cliente restrito ao principal autenticado, com autocommit. Cada comando é
// independente para que a reserva sobreviva à queda do processo ou do provedor.
interface Banco {
  query(sql: string, valores: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

const filtro = 'tenant = $1 AND titular = $2 AND mapa = $3 AND versao = $4';

function chave({ tenant, titular, mapa, versao }: Pedido) {
  return [tenant, titular, mapa, versao];
}

/** Caminho somente leitura, inclusive para PDF. Nunca inicia geração. */
export async function lerConclusao(banco: Banco, pedido: Pedido): Promise<Retrato | null> {
  const { rows } = await banco.query(
    `SELECT retrato FROM mapa_ensaio.retratos WHERE ${filtro}`, chave(pedido));
  return (rows[0]?.retrato as Retrato | undefined) ?? null;
}

export class ReservaPendente extends Error {
  constructor() {
    super('Geração reservada sem entrega disponível');
  }
}

export function repositorioPostgres(banco: Banco): RepositorioConclusao {
  return {
    async obterOuCriar(pedido, criar) {
      const valores = chave(pedido);
      const { rows } = await banco.query(
        `SELECT pacote FROM mapa_ensaio.pacotes WHERE ${filtro}`, valores);
      if (!rows.length) throw new Error('Mapa indisponível');

      // PK e autocommit garantem um vencedor, sem manter transação durante a geração.
      const reserva = await banco.query(
        `INSERT INTO mapa_ensaio.reservas (tenant, titular, mapa, versao)
         VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING versao`, valores);
      if (!reserva.rows.length) {
        const anterior = await lerConclusao(banco, pedido);
        if (anterior) return anterior;
        // Falha de persistência ou geração ainda em curso. Não repetir o provedor.
        throw new ReservaPendente();
      }

      const retrato = await criar(rows[0].pacote);
      const salvo = await banco.query(
        `INSERT INTO mapa_ensaio.retratos (tenant, titular, mapa, versao, retrato)
         VALUES ($1, $2, $3, $4, $5) RETURNING retrato`, [...valores, JSON.stringify(retrato)]);
      return salvo.rows[0].retrato as Retrato;
    },
  };
}
