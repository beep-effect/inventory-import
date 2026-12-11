---
type: Decision
title: "beep is the one door: it forwards to the app's and ontology's CLIs"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Forward/Forward.schema.ts
  - packages/tooling/tool/cli/test/Forward.test.ts
---

With [the root's scripts a short named list](2026-12-03-the-roots-scripts-are-a-short-named-list.md), the root names
that reached the app's CLI (`auth:schema`, `telemetry`) and ontology's (`ontology:write`) go. Asked by dialog on
2026-12-03. I chose; the agent recommended the same.

- Question: how does someone at the root reach and find the app's and ontology's commands?
- Answer: "beep forwards to them (Recommended)". `bun run beep app ...` and `bun run beep ontology ...` pass through to
  those CLIs, so `bun run beep --help` is the one place to start. Each CLI still owns its commands; nothing is written
  twice. "Run as" in `docs/standards/commands-only.md` is amended.
- Rejected: each CLI reached on its own (`bun run --cwd apps/inventory ...`), where `beep --help` shows only part of
  what can be run; the app's and ontology's commands moved into beep (the repository CLI would import the app).
- Where: the beep CLI's groups (`Groups.command.ts`), `docs/standards/commands-only.md`.
- Reverse: the two groups are removed and the standard's line restored.
