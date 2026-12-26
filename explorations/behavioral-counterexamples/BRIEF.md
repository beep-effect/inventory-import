---
type: Brief
title: Can an agent find the next workflow mistake?
description: One on-demand experiment to discover missing rules, search short histories and test the result against a hidden change and a legal control.
---

# Can an agent find the next workflow mistake?

## Problem

Two callers each heard that their decision was final. The workflow kept only one step.
[Serializing submissions](https://github.com/beep-effect/inventory-import/pull/2078) fixed that race.
Then a failed notification left a recipient with two messages even when the calls ran in sequence.
[Both runners agreed](research/01-two-workflow-histories.md) on what happened.

An agent knows how to check a rule once someone names it. [What led Benjamin here](CAPTURE.md)
was the harder question of how an agent could have found the missing rule in the first place.

## Appetite

[One experiment on demand](decisions/2026-12-16-one-experiment.md) in [workflow](decisions/2026-12-16-workflow-first.md).
Use synthetic data and both in-memory runners. Limit the first search to one decision per run,
up to two runs, three submissions and one injected failure per case. Record the bounds and the
orders actually tried. Stop after one blind trial and its replays. A miss stays in the report.

## Sketch

1. An agent reads the contract and names the observers, the identity of a decision and the outcomes
   each observer can rely on. It cites the source of each rule. Then it reads the implementation
   for ways the observers could disagree. [The search notes](research/02-what-the-checks-can-miss.md)
   give prompts for this pass.
2. Code generates short histories. Pause at an action with an explicit signal, vary who runs next
   and fail before or after a visible effect. Include duplicates, opposing commands and an unrelated
   run that must still progress. Compare responses, recorded steps and what a separate recipient
   received. Check legal sequential orders independently of the production reducer.
3. Reproduce the old race and check the repair. Reproduce the failed notification with and without
   overlap. [Two final decisions conflict](decisions/2026-12-16-final-messages.md). Change the first
   message to provisional and check that the search accepts the difference. These examples are public.
4. Freeze the rules, generator, bounds and verdicts the search can give before the blind trial.
   An independent setter supplies an undisclosed behavioral change and a valid control in neutral
   order, with the answer key kept apart. Give the agent the same public contract for both.
   Record what the agent saw. Keep the key closed until the agent records both verdicts and any
   missing rule. Disclosure before then invalidates the blind result.
5. Remove unnecessary calls, pauses and states. Replay on a fresh instance and check that the same
   observation survives. For a defect, cite the requirement and show the failure disappears when
   the change is removed. For an [unsettled rule](decisions/2026-12-16-missing-rules.md), show Benjamin
   the example and how two plausible answers would change the verdict. Keep unanswered cases visible.

The [discovery test](decisions/2026-12-16-test-discovery.md) requires all three results after calibration.
The search catches the hidden change, accepts the valid control and brings Benjamin an unstated
assumption with a concrete consequence. The public finality question no longer counts.
Record misses and false alarms alongside successes. Report time to first useful example, time to
shrink it, fresh replay time and compute cost. Keep the small replays and the method another agent
can follow. State what a second domain would need to supply.

## Rabbit holes

- A timeout could mean a slow test. Show which action entered and what is still waiting.
- A single legal ordering is enough to explain overlapping successes where the contract allows it.
  Insisting on the first caller winning can reject a correct runner.
- A planted fault tests sensitivity to that change. It cannot establish how many mistakes remain.
  If the trial misses, preserve the result before changing the search.

## No-gos

No change to production workflow behavior or recovery policy. No live effects, second domain,
shared package, CI gate or archive of generated traces. A pilot rule about messages gives no
guarantee about delivery across processes or restarts.

## Map

The proposed goal is `workflow-counterexamples`. Its first slice follows one pair of opposing
submissions through a generated schedule to a minimized replay on each runner.

| Work | Starting point |
| --- | --- |
| First slice | [Runner contract](../../packages/foundation/modeling/workflow/src/WorkflowRunner.ts), [coordination in the regression tests](../../packages/foundation/modeling/workflow/test/WorkflowAgreement.test.ts), [scratchpad](../../docs/scratchpad.md). NET-NEW schedule generator, independent expectations and shrinker. |
| Observe partial failure | [Test catalogue](../../packages/foundation/modeling/workflow/src/WorkflowCatalog.ts) and [the probe](research/01-two-workflow-histories.md). NET-NEW recipient with declared finality and fault controls. |
| Blind trial and handoff | NET-NEW challenge, control, decision example, replay records and timings. Use the [scoring guide](research/02-what-the-checks-can-miss.md#how-to-score-a-trial). |
| Later, if the trial earns another domain | [Catalog take-back](https://github.com/beep-effect/inventory-import/blob/d9c6a65e7974b68b7f2b43ec08a0ab5944e4464b/apps/inventory/test/server/TakeBackCutOff.slow.test.ts) has independent stores. Check what transfers before deciding on shared tooling. |
