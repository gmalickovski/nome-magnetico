import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { initdb, pg_ctl } from '@embedded-postgres/linux-x64';
import { repositorioPostgres } from '../../src/backend/mapa/conclusao-postgres.ts';

export async function cluster(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dev515-'));
  const data = join(dir, 'pg');
  execFileSync(initdb, ['-D', data, '-U', 'preparador', '--auth-local=trust',
    '--auth-host=reject', '--no-locale', '-E', 'UTF8']);
  execFileSync(pg_ctl, ['-D', data, '-l', join(dir, 'pg.log'), '-o',
    `-k ${dir} -c listen_addresses='' -c unix_socket_permissions=0700 -c log_min_error_statement=panic -c log_parameter_max_length_on_error=0`, '-w', 'start']);
  const clientes = [];
  t.after(async () => {
    await Promise.all(clientes.map(c => c.end()));
    execFileSync(pg_ctl, ['-D', data, '-m', 'fast', '-w', 'stop']);
    rmSync(dir, { recursive: true, force: true });
  });
  async function conectar(user) {
    const c = new pg.Client({ user, database: 'postgres', host: dir, port: 5432, ssl: false });
    await c.connect();
    clientes.push(c);
    return c;
  }
  const admin = await conectar('preparador');
  for (const arq of ['ensaio.sql', 'biblioteca.sql'])
    await admin.query(readFileSync(new URL(arq, import.meta.url), 'utf8'));
  return { escritor: await conectar('escritor'), leitor: await conectar('leitor'),
    terceiro: await conectar('terceiro') };
}

// A confirmação não chama o motor nem o simulador. Pacote, retrato, versão e
// bytes entram juntos ou nenhum entra. A PK também protege contra duas sessões.
export async function confirmar(db, previa) {
  const { pedido, retrato, snapshot, html, pdf } = previa;
  const args = [pedido.tenant, pedido.titular, pedido.mapa, pedido.versao];
  await db.query('BEGIN');
  try {
    await db.query('INSERT INTO mapa_ensaio.pacotes VALUES ($1,$2,$3,$4,$5)', [...args, retrato.pacote]);
    await repositorioPostgres(db).obterOuCriar(pedido, async () => retrato);
    await db.query('INSERT INTO mapa_ensaio.biblioteca VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [...args, snapshot, html, pdf]);
    await db.query('COMMIT');
  } catch (erro) {
    await db.query('ROLLBACK');
    throw erro;
  }
}
