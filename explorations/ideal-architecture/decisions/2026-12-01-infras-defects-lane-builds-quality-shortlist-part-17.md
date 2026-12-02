---
type: Decision
title: "infra's defects lane of step 6 builds quality-shortlist-build's part 17 with it"
date: 2026-12-01
state: answered
---

Step 6 of [reference-grade](../../../goals/reference-grade/PLAN.md) empties `infra`'s `or-die` ledger (7 places).
Its `rejection` place, `refusedDies` (`packages/infra/src/internal/Deployment.config.ts:65`, used by the stacks' calls
that lift a plan rule's refusal), is also the first place of part 17 of
[quality-shortlist-build](../../../goals/quality-shortlist-build/PLAN.md). Benjamin answered that part ("Apply all 7",
[decision](2026-12-01-an-operator-fixable-deploy-failure-is-a-named-config-error.md)), but it was still "todo, ask
before". Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose the
recommendation. Benjamin can supersede it.

- Question: how is `infra`'s lane done, given part 17?
- Answer: "Build part 17 with it (Recommended)". One `infra` pull request does both. Fixable deploy refusals
  (`refusedDies`, `InfraStage`'s two) stay typed through the stack and print as config errors that name the step.
  `OpReferences` counts only `NotFound` as an absent file (part 17's `:99` and `:122`). Step 6's other places are done
  in the same pull request. Part 17 is marked done in quality-shortlist-build's PLAN with the pull request. Part 16
  (settings decoded at the boundary, [decision](2026-12-01-settings-are-decoded-at-start-up-and-a-refusal-names-the-variable.md))
  stays quality-shortlist's: where its lines meet this lane's, the lane keeps to the `or-die` places and its pull
  request names the lines part 16 will still change. Nothing is deployed to check against, so the stack's refusals
  are checked by tests only.
- Rejected: step 6 only, with part 17 later (`refusedDies` rewritten twice); leave `infra` to part 17's lane tonight.
- Where: `packages/infra/src/internal/Deployment.config.ts`, `InfraStage.service.ts`, `OpReferences.stack.ts`,
  `InventoryLocal.stack.ts`; [reference-grade PLAN](../../../goals/reference-grade/PLAN.md), "Step 6, defects";
  [quality-shortlist-build PLAN](../../../goals/quality-shortlist-build/PLAN.md), part 17.
- Reverse: part 17's refusals made defects again by a new decision.
