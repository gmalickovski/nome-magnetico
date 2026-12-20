---
name: handoff
description: Compact the current conversation into a handoff document for another agent to pick up.
argument-hint: "What will the next session be used for?"
disable-model-invocation: true
---

> **Adaptação Nome Magnético (precedência local):** Adaptação Nome Magnético: ideia/plano e spec vivem no Notion; Linear só quando o plano aprovado virar implementação. Não criar CONTEXT.md/GLOSSARY.md/ADR concorrente sem decisão de Guilherme — termos e decisões vão para a arquitetura/Notion, salvo ADR técnico aprovado na issue. Arquitetura e design system do Nome Magnético mandam acima desta skill; sandbox/cofre Nome Magnético Teste e slate valem para código.

Write a handoff document summarising the current conversation so a fresh agent can continue the work. Save to the temporary directory of the user's OS (`$TMPDIR`, else `/tmp`; `%TEMP%` on Windows) - not the current workspace.

Start the document with the date and time you wrote it, and tell the next agent that every claim was true then but may have moved on: check any state (branches, PRs, issues) before acting on it.

Include a "suggested skills" section in the document, naming which skills the next agent should call the Skill tool for.

Do not duplicate content already captured in other artifacts (specs, plans, ADRs, issues, commits, diffs). Reference them by path or URL instead.

Redact any sensitive information, such as API keys, passwords, or personally identifiable information.

If the user passed arguments, treat them as a description of what the next session will focus on and tailor the doc accordingly.
