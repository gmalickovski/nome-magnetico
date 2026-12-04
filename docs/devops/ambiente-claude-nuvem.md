# Ambiente do Claude Code na nuvem (`nome-magnetico`)

Sessões do Claude Code em claude.ai/code rodam num container descartável, no ambiente pessoal `nome-magnetico`. Ele usa só recursos de TESTE (ver [AGENTS.md#ambientes](../../AGENTS.md#ambientes)). Validado em 04/12/2026.

## O que o ambiente tem

- **Script de configuração:** `npm ci`, as dependências Python do PDF (`scripts/pdf-offline-requirements.txt`) e o CLI do 1Password. Roda quando o container é criado.
- **Variáveis (sem segredo):** `APP_ENV=development`, `APP_URL`, `SUPABASE_URL`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `SUPPORT_N8N_TEST_MODE=true`, `SUPPORT_DISABLE_LEGACY_SMTP_COPY`, `NODE_USE_ENV_PROXY=1` e `SUPABASE_SERVICE_ROLE_KEY=proxy-injected` (valor falso; ver abaixo).
- **Segredos de rede:** ficam nas configurações do ambiente, nunca no container. O proxy da sessão troca o valor do cabeçalho em cada requisição ao host:

| Host | Cabeçalho | Origem |
|---|---|---|
| `kbqrkkltjvmxomrgsrbc.supabase.co` | `apikey` e `Authorization: Bearer` | `service_role` do Supabase TESTE |
| `api.stripe.com` | `Authorization` | chave secreta sandbox |
| `api.groq.com`, `api.openai.com` | `Authorization` | chaves TESTE |
| `api.typesafe.ai` | `Authorization` | Jev TESTE |
| `mailtrap.io` | `Authorization` | API do Mailtrap |
| `n8n.studiomlk.com.br` | `X-Internal-Secret` | webhook de suporte TESTE |

- **Rede:** registros de pacotes, servidores MCP, os hosts acima, `nomemagnetico.com.br` (smoke do deploy) e os hosts do 1Password.

## Regras práticas

1. **Código que lê uma chave de variável:** a variável precisa existir com um valor falso (`proxy-injected`). O proxy troca o cabeçalho na saída. Ex.: `src/backend/db/supabase.ts` exige `SUPABASE_SERVICE_ROLE_KEY`.
2. **Supabase precisa dos dois cabeçalhos no mesmo segredo.** O `supabase-js` envia a chave em `apikey` e em `Authorization: Bearer`. Cada host aceita um segredo só; um segundo segredo para o mesmo host substitui o primeiro. Só `apikey` faz as consultas caírem como `anon`; só `Authorization` dá `Invalid API key`.
3. **Node precisa de `NODE_USE_ENV_PROXY=1`.** O `fetch` nativo do Node 22 ignora `HTTPS_PROXY`. Sem a variável, a requisição sai sem passar pelo proxy e sem a chave (`Invalid API key` no Supabase, host não encontrado no Groq). A variável está cadastrada nas configurações do ambiente e entra sozinha em toda sessão nova: não precisa de prefixo. Ela só vale para sessões abertas depois do cadastro; se `echo $NODE_USE_ENV_PROXY` vier vazio, passe na frente do comando:

```bash
NODE_USE_ENV_PROXY=1 npm test
```

O Node avisa `EnvHttpProxyAgent is experimental` na saída. É esperado e pode ser ignorado.

4. **GitHub:** entra pelo app Claude instalado no repositório. Nada de MCP do GitHub nem token. Só `gh api` (REST) funciona; `gh pr`, `gh repo view` e `gh search` são recusados. Fluxo de branch e PR: skill [`slate-nuvem`](../../.claude/skills/slate-nuvem/SKILL.md). Acesso quebrado: reconectar em https://claude.ai/connect-github.
5. **Sentry e n8n:** usar os conectores do claude.ai (projeto `studio-mlk/nome-magnetico`; workflows do n8n). O segredo `X-Internal-Secret` serve só para o webhook de suporte, não para a API do n8n.
6. **Container descartável:** faça push antes de encerrar.

## Como conferir

```bash
curl -s -o /dev/null -w "%{http_code}\n" -H "apikey: x" -H "Authorization: Bearer x" \
  "https://kbqrkkltjvmxomrgsrbc.supabase.co/auth/v1/admin/users?per_page=1"   # 200 = service_role
curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer x" https://api.groq.com/openai/v1/models   # 200
```

Conferir pelo Node (o caminho do app), sem prefixo:

```bash
node -e 'fetch("https://api.groq.com/openai/v1/models",{headers:{Authorization:"Bearer x"}}).then(r=>console.log(r.status))'   # 200
```

Resultado de 04/12/2026, numa sessão nova sem prefixo: `NODE_USE_ENV_PROXY=1` presente; Supabase e Groq responderam 200 pelo `fetch` do Node; `getSupabaseAdmin()` leu `textos_numerologia` e o admin do Auth; `npm test` passou (1.209 testes, 0 falhas).
