---
type: Decision
title: "NotSentElsewhere is a typed refusal, not a defect"
date: 2026-11-29
state: answered
governs:
  - packages/client/src/Member.runtime.ts#NotSentElsewhere
  - packages/kernel/src/Invariant.errors.ts#Invariant
reversal: "Send it with Effect.die again and have sayCause look among defects."
---

Question: what `NotSentElsewhere` is. `Member.atoms.ts` sends it as a defect, and it reaches the screen only because
`Cause.squash` returns defects.

Answer: a typed refusal. The write atoms' error type is widened, it has its own words, and it is not reported as a
bug. `Effect.die` is for a broken invariant only, as the skill's rule 36 says. "I chose; the agent recommended the
same."

Rationale: the defect channel should hold nothing a reader must know to be expected. Rejected: keeping it a defect
that the reporter ignores.
