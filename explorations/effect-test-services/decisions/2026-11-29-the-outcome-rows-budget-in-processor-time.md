---
type: Decision
title: "The outcome query's linear-time budget is held in processor time"
date: 2026-11-29
state: answered
reversal: "Put the wall-time bound back and name it in engineering.md as the one exception."
---

Question: `packages/catalog/host/test/OutcomeRows.property.test.ts:421` asserts under 1,000 ms of wall time, and
`docs/standards/engineering.md` says a budget is held in processor time.

Answer: move it to processor time, as `packages/tooling/tool/cli/test/Startup.test.ts` does.
"I chose; the agent recommended the same."

Rationale: the rule it guards (linear, not quadratic) survives, and a busy runner no longer bears on it. Rejected:
asserting linearity by a count of work (never flaky, but may need the adapter changed to be countable); keeping
wall time as a recorded exception.
