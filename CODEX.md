# CODEX.md

Base rápida para Codex neste projeto.

- Leia `AGENTS.md` primeiro e a skill `.agents/skills/studio-mlk-nome-magnetico-inicializacao/SKILL.md`.
- Produto, marca e workflow vigentes vivem no Notion (links no `AGENTS.md`); `CLAUDE.md` é a referência técnica do código atual.
- Trabalhe em branch `linear/dev-XXX-slug` com PR em rascunho, seguindo `LINEAR.md` e a skill `slate`. Nunca commit direto na `main`. Merge, tag e deploy só com OK explícito do Guilherme.
- Ambiente de teste sempre: cofre 1Password **Nome Magnético Teste**, sandbox, sem fallback para produção.
- Comandos principais: `npm run dev`, `npm test`, `npx astro check`, `npm run build`, `npm run preview`.
- Deploy só por tag semver `v*.*.*`; merge na `main` não faz deploy. Consulte `DEPLOY.md`.
- Não importar `src/backend/` em componentes React. Validar endpoints com Zod. Toda chamada de IA passa pelo LoopGuard.
- Copy fala só do Triângulo da Vida; "Tensão Vibracional", nunca "incompatível"; sem radiestesia/pêndulo; sem promessa garantida.
- "Nome Social" é só termo interno/legado; publicamente é Harmonização Magnética. Nome da empresa não se anuncia. Nunca usar "Astro" como marca ou copy.
- Documentar em `docs/architecture/`, `docs/sops/`, `docs/snippets/` ou `docs/devops/`.
