---
type: Decision
title: "The root's script list is closed by a law"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03. I chose; the agent recommended the same.

- Question: what keeps the root list from growing back?
- Answer: "Closed list in a law (Recommended)". `scripts:check` holds the root `package.json` to the names of
  [the short list](2026-12-03-the-roots-scripts-are-a-short-named-list.md). Another name fails `bun run check`;
  adding one is my decision, written as a decision file, as an exception to commands-only is.
- Rejected: a ceiling on the count (the names drift); no guard (parallel sessions add aliases out of habit).
- Where: `packages/tooling/tool/cli/src/commands/Laws/` (`Scripts.check.ts`), `docs/laws.md`,
  `docs/standards/commands-only.md`.
- Reverse: the list is dropped from the law.
