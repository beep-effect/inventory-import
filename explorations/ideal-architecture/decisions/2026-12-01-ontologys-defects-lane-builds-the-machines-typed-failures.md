---
type: Decision
title: "ontology's defects lane builds part 20's finding on the reasoner machine's failures with it"
date: 2026-12-01
state: answered
---

Step 6 of [reference-grade](../../../goals/reference-grade/PLAN.md) empties `ontology`'s `or-die` ledger: six places
in `packages/ontology/src/ReasonMachine.service.ts`. They are one of the fifteen findings of part 20 of
[quality-shortlist-build](../../../goals/quality-shortlist-build/PLAN.md) (`goals/package-quality-loop/held.md`,
`ReasonMachine.service.ts:177`): the machine layer's `orDie`, so a pin that does not decode is a defect although
`reason()` declares it typed; a missing cache setting; and the work folder and document that could not be made or
written. Benjamin's word on that finding is that each be a typed machine failure keeping its cause, handled beside the
gate's refusals. Step 6's rule alone would name a missing setting a defect. Benjamin delegated this decision to the
orchestrator (night of 2026-12-01); the orchestrator chose the recommendation. Benjamin can supersede it.

- Question: how is `ontology`'s lane done, given part 20's finding?
- Answer: "Build that finding (Recommended)". Benjamin's own word on the finding takes precedence over step 6's
  general rule. One `ontology` pull request empties the ledger the way the finding asks; part 20 marks that one
  finding done with the pull request, and its other fourteen stay todo.
- Rejected: step 6 only, naming each place a defect (the finding rewrites the same lines later); leave `ontology` to
  part 20's lane tonight.
- Where: `packages/ontology/src/ReasonMachine.service.ts`, `Reason.service.ts`, `commands/Reason.command.ts`;
  [reference-grade PLAN](../../../goals/reference-grade/PLAN.md), "Step 6, defects";
  [quality-shortlist-build PLAN](../../../goals/quality-shortlist-build/PLAN.md), part 20.
- Reverse: the machine's failures made defects again by a new decision.
