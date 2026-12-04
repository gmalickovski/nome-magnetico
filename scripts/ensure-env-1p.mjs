import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

// Claude Code na nuvem: as variáveis vêm do ambiente `nome-magnetico` e as chaves
// são injetadas pelo proxy. Não há 1Password nem `.env` (docs/devops/ambiente-claude-nuvem.md).
if (process.env.CLAUDE_CODE_REMOTE === 'true') {
  console.log('[env:1p] Claude Code na nuvem: usando as variáveis do ambiente, sem .env.');
} else if (!existsSync('.env') && existsSync('.env.1password')) {
  console.log('[env:1p] .env não encontrado neste worktree. Injetando via 1Password CLI...');
  execSync('op inject -i .env.1password -o .env --force', { stdio: 'inherit' });
}
