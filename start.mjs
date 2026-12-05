import dotenv from 'dotenv';
import { readFileSync } from 'node:fs';

// 1. Roda a função e carrega as 22 variáveis na memória PRIMEIRO
dotenv.config({ path: '/var/www/webapp/nome-magnetico/.env' });

// 2. DEV-381: release do Sentry. O deploy grava dist/RELEASE (tag vX.Y.Z) junto do build.
// O arquivo vale mais que a variável: o pm2 guarda o env do deploy anterior e o
// `--update-env` nem sempre repassa o novo valor. Sem o arquivo, segue o env como está.
try {
  const release = readFileSync(new URL('./dist/RELEASE', import.meta.url), 'utf8').trim();
  if (release) process.env.SENTRY_RELEASE = release;
} catch {
  // sem arquivo (build antigo ou local): mantém SENTRY_RELEASE do ambiente, se houver
}

// 3. SÓ DEPOIS que o ambiente está pronto, "chama" o Astro dinamicamente
import('./dist/server/entry.mjs');
