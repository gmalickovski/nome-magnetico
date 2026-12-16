import { existsSync, lstatSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import dotenv from 'dotenv';

const origin = 'http://127.0.0.1:4321';
const appName = 'nome-magnetico';
const serviceArgs = ['ecosystem.config.cjs', '--update-env'];

function usable(dir) {
  return existsSync(dir) && lstatSync(dir).isDirectory()
    && existsSync(join(dir, 'client')) && lstatSync(join(dir, 'client')).isDirectory()
    && existsSync(join(dir, 'server/entry.mjs')) && lstatSync(join(dir, 'server/entry.mjs')).isFile();
}

export async function healthy({ request = fetch, now = () => performance.now(), delay = sleep } = {}) {
  const deadline = now() + 60_000;
  while (now() < deadline) {
    const started = now();
    try {
      const response = await request(origin + '/api/health?deep=1', {
        redirect: 'error', signal: AbortSignal.timeout(Math.max(1, Math.ceil(Math.min(5000, deadline - started)))),
      });
      if (response.status === 200 && (await response.json()).db === 'ok' && now() < deadline) return true;
    } catch { /* serviço ainda indisponível */ }
    await delay(Math.max(0, Math.min(started + 5000, deadline) - now()));
  }
  return false;
}

export async function smoke(root, request = fetch) {
  try {
    const secret = dotenv.parse(readFileSync(join(root, '.env'))).INTERNAL_API_SECRET;
    if (!secret) throw new Error();
    const response = await request(origin + '/api/internal/sentry-test', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { 'X-Internal-Secret': secret },
    });
    if (response.status === 200) {
      const result = await response.json();
      if (result.ok === true && /^[a-f0-9]{32}$/i.test(result.eventId)) {
        console.log(result.eventId);
        return;
      }
    }
    console.warn('AVISO: smoke Sentry sem confirmação (HTTP %d).', response.status);
  } catch { console.warn('AVISO: smoke Sentry indisponível.'); }
}

function pm2(command) {
  return execFileSync('pm2', command, {
    timeout: 30_000, killSignal: 'SIGKILL', encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function restartOrStart(service) {
  try {
    service(['restart', ...serviceArgs]);
  } catch (error) {
    const stderr = stripVTControlCharacters(String(error?.stderr ?? '')).trim();
    if (!Number.isInteger(error?.status) || error.status <= 0 || error.signal
      || stderr !== `[PM2][ERROR] Process or Namespace ${appName} not found`) throw error;

    const list = JSON.parse(service(['jlist']));
    if (!Array.isArray(list) || list.some(entry => typeof entry?.name !== 'string' || entry.name === appName)) throw error;
    console.warn('Processo %s ausente no PM2. Iniciando pelo ecosystem.', appName);
    service(['start', ...serviceArgs]);
  }
}

export async function activate(root, { check = healthy, telemetry = smoke, service = pm2 } = {}) {
  const dist = join(root, 'dist');
  const backup = join(root, 'dist.old');
  const staging = join(root, '.deploy-staging/dist');
  if (lstatSync(backup, { throwIfNoEntry: false })) throw new Error('dist.old preexistente: preservar e inspecionar a troca anterior.');
  if (!usable(staging) || !existsSync(join(staging, 'RELEASE')) || !readFileSync(join(staging, 'RELEASE'), 'utf8').trim()) throw new Error('Staging incompleto; troca cancelada.');
  const previous = Boolean(lstatSync(dist, { throwIfNoEntry: false }));
  if (previous && (!usable(dist) || !await check())) {
    console.warn('AVISO: dist anterior sem saúde comprovada. Preservando como backup e tentando o candidato.');
  }
  if (previous) renameSync(dist, backup);
  let promoted = false;
  let phase = 'promoção do staging';
  try {
    renameSync(staging, dist);
    promoted = true;
    phase = 'restart/start do PM2';
    if (previous) restartOrStart(service);
    else service(['start', ...serviceArgs]);
    phase = 'health profundo do candidato';
    if (!await check()) throw new Error();
    console.log('Health profundo OK (HTTP 200, db ok).');
    phase = 'persistência do PM2 para o candidato';
    service(['save']);
  } catch {
    console.error('Falha na etapa: %s.', phase);
    if (!previous || !usable(backup)) throw new Error('Ativação falhou sem backup íntegro; artefatos preservados.');
    try {
      if (promoted) {
        const evidence = mkdtempSync(join(root, 'deploy-failed-'));
        renameSync(dist, join(evidence, 'dist'));
        console.error('Candidato preservado em %s.', evidence);
      }
      renameSync(backup, dist);
      restartOrStart(service);
      if (!await check()) throw new Error();
    } catch { throw new Error('Ativação e recuperação falharam; preservar dist/dist.old e inspecionar PM2 e banco.'); }
    try {
      service(['save']);
    } catch {
      throw new Error('Ativação falhou; dist anterior restaurado e health profundo confirmado, mas pm2 save falhou na recuperação. Estado após reboot não confirmado.');
    }
    throw new Error('Ativação falhou; dist anterior restaurado, health profundo confirmado e estado do PM2 salvo.');
  }
  await telemetry(root);
  if (previous) {
    rmSync(backup, { recursive: true });
    console.log('dist.old removido após confirmação de saúde e persistência do PM2.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  activate(process.cwd()).catch(error => { console.error(error.message); process.exitCode = 1; });
}
