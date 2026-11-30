---
type: Decision
title: "The waits law refuses what was decided and no more; what it does not see is written down"
date: 2026-11-29
state: answered
reversal: "Add Bun.sleep and the node:timers/promises setTimeout to the law, or every it.live test to its ledger."
---

Question: a reviewer of the law found real waits it does not see in a test: `Effect.delay`, a retry or poll a
`Schedule` drives under `it.live`, `Bun.sleep`, and `setTimeout` from `node:timers/promises` under another name.
Should the law refuse more than `Effect.sleep` and `setTimeout` in a test and `DateTime.nowUnsafe` in source?

Answer: no. The law stays as decided, and the header of
`packages/tooling/tool/cli/src/commands/Laws/internal/waitsCode.ts` and `docs/laws.md` list exactly what it does not
see. "I chose; the agent recommended the same."

Rationale: the two forms are what the 33 waiting test files use. Rejected: adding the two that are always a real
wait (`Bun.sleep`, the promises timer); putting every `it.live` test in the ledger (about 243 call sites, most live
for reasons other than time, each needing an exception).
