---
type: Decision
title: "Every boundary span says its outcome in an attribute"
date: 2026-11-29
state: answered
governs:
  - packages/foundation/primitive/observability/src/Keys.vocab.ts#Outcome
reversal: "Remove the helper; read the exception's tag."
---

Question: how a trace tells a typed refusal from a defect, when Effect ends the span as Error for both.

Answer: one helper, in the trailing-transform position of `Effect.fn`, writes `app.outcome` (ok, refused, defect,
interrupted) and `error.type` from the Cause. Charts and alerts filter on `app.outcome = defect`. The span status
stays as Effect sets it. "I chose; the agent recommended the same."

Rationale: no handler is restructured, and Effect's own HTTP span would say Error either way. Rejected: rebuilding
boundary spans so a refusal closes cleanly, and no attribute.

Watch: where `orDie` sits against the helper in the pipe decides whether a failure reads refused or defect
(research 05).
