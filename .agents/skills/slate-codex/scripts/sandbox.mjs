import { createServer } from 'node:net';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function validateTest(env) {
  const test = 'https://kbqrkkltjvmxomrgsrbc.supabase.co';
  if (env.SUPABASE_URL !== test || env.PUBLIC_SUPABASE_URL !== test ||
      !env.SUPABASE_SERVICE_ROLE_KEY || !env.PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error('Supabase de TESTE ausente ou destino incorreto.');
  }
  if (!env.STRIPE_SECRET_KEY?.startsWith('sk_test_') ||
      !env.PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith('pk_test_') ||
      !env.STRIPE_PUBLISHABLE_KEY?.startsWith('pk_test_')) {
    throw new Error('Stripe de TESTE não confirmado.');
  }
}

function probe(host, port) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', error => error.code === 'EADDRINUSE' ? resolve(null) : reject(error));
    server.listen({ host, port, exclusive: true }, () => {
      const selected = server.address().port;
      server.close(() => resolve(selected));
    });
  });
}

export async function selectPort(mode, portals = [], available = probe) {
  if (mode === 'local' || mode === 'desktop') {
    const host = '127.0.0.1';
    const port = await available(host, 4329) ?? await available(host, 0);
    return { host, port, url: 'http://' + host + ':' + port };
  }
  if (mode !== 'cloud') throw new Error('Use local, desktop ou cloud.');
  const host = '0.0.0.0';
  const http = portals.filter(p => p.protocol === 'http' && Number.isInteger(p.port) &&
    p.port >= 1024 && p.port <= 65535 && ![8000, 8085].includes(p.port) && p.url);
  http.sort((a, b) => Number(b.port === 4329) - Number(a.port === 4329));
  for (const { port, url } of http) {
    const origin = new URL(url);
    if (origin.protocol !== 'https:' || origin.username || origin.password ||
        origin.pathname !== '/' || origin.search || origin.hash) continue;
    if (await available(host, port)) return { host, port, url };
  }
  throw new Error('Nenhuma prévia HTTP disponível. Confira as portas cadastradas e os processos ativos.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , mode, json] = process.argv;
  if (['.env', '.env.local', '.env.development', '.env.development.local'].some(existsSync)) {
    throw new Error('Use uma worktree limpa, sem arquivos de credenciais locais.');
  }
  validateTest(process.env);
  const { host, port, url } = await selectPort(mode, json ? JSON.parse(json) : []);
  const env = { ...process.env, NODE_ENV: 'development', APP_ENV: 'development', APP_URL: url };
  for (const key of ['OP_SERVICE_ACCOUNT_TOKEN', 'OPENAI_API_KEY', 'GROQ_API_KEY',
    'TYPESAFE_API_KEY', 'N8N_WEBHOOK_SUPPORT', 'SENTRY_AUTH_TOKEN', '__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS']) {
    delete env[key];
  }
  if (mode === 'cloud') env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS = new URL(url).hostname;
  console.log('Iniciando sandbox na porta', port);
  execFileSync('npm', ['--ignore-scripts', 'run', 'dev', '--', '--config',
    '.agents/skills/slate-codex/scripts/astro.sandbox.mjs', '--host', host, '--port', String(port)],
    { env, stdio: 'inherit', shell: process.platform === 'win32' });
}
