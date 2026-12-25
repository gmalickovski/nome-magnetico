---
name: research
description: Investigate a question against high-trust primary sources and capture the findings as a Markdown file in the repo. Use when the user wants a topic researched, docs or API facts gathered, or reading legwork delegated to a background agent.
---

> **Adaptação Nome Magnético (precedência local):** Adaptação Nome Magnético: ideia/plano e spec vivem no Notion; Linear só quando o plano aprovado virar implementação. Não criar CONTEXT.md/GLOSSARY.md/ADR concorrente sem decisão de Guilherme — termos e decisões vão para a arquitetura/Notion, salvo ADR técnico aprovado na issue. Arquitetura e design system do Nome Magnético mandam acima desta skill; sandbox/cofre Nome Magnético Teste e slate valem para código.

Spin up a **background agent** to do the research, so you keep working while it reads. Start it with a fresh context window.

Its job:

1. Investigate the question against **primary sources** (official docs, source code, specs, first-party APIs), not a secondary write-up of them. Follow every claim back to the source that owns it.
2. Write the findings to a single Markdown file, citing each claim's source.
3. Save it where the repo already keeps such notes; match the existing convention, and if there is none, put it somewhere sensible and say where.
