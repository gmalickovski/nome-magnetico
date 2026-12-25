import pg from 'pg';
import { concluirEnsaio } from '../../src/backend/mapa/conclusao.ts';
import { repositorioPostgres, ReservaPendente } from '../../src/backend/mapa/conclusao-postgres.ts';
import { once } from 'node:events';

const [[config, pedido]] = await once(process, 'message');
const banco = new pg.Client(config);
await banco.connect();
try {
  process.send('pronto');
  await once(process, 'message');
  const resultado = await concluirEnsaio(pedido, repositorioPostgres(banco), async () => {
    process.send('chamou');
    await once(process, 'message');
    throw new Error('Falha simulada');
  }, 15000);
  process.send(resultado);
} catch (erro) {
  if (!(erro instanceof ReservaPendente)) throw erro;
  process.send('pendente');
} finally {
  await banco.end();
  process.disconnect();
}
