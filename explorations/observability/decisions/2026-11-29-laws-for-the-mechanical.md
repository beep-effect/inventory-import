---
type: Decision
title: "The shapes a tool can see become laws; the judgement rules stay standards"
date: 2026-11-29
state: answered
reversal: "Delete the new checks and keep the standards' text."
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/failuresCode.ts
---

Question: how strongly the practices are enforced, when none of the laws in `bun run check` reads `Cause.squash`,
`Effect.ignore`, `String(cause)`, span names, metrics or a scope opened by hand.

Answer: laws for the mechanical shapes: `Cause.squash` feeding words (20 sites), a swallow with no log
(`Effect.ignore`, `.catch(() => {})`), `String(cause)`, a global `Effect.run*` in browser code, and `Effect.die` with
a string (16 sites). What to log and which attributes a span carries stay standards an agent and a reviewer read. "I
chose; the agent recommended the same."

Rationale: rules without a check are the ones that drift here. Rejected: laws for span names, metric declarations
and log keys too (about 220 spans to touch first, and such checks are met with noise), and guidance only.
