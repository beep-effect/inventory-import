---
type: Research
title: Two workflow histories that hide an action
description: A race allowed two winners. After serialization, a failed second action can still leave a recipient with both messages.
---

# Two workflow histories that hide an action

What did the caller hear, what did the runner keep, and what reached the recipient?
Each gives a different part of the answer. Reading just the final state misses both examples below.

## Two winners

In the [earlier runner](https://github.com/beep-effect/inventory-import/blob/34ac12f7c533dca9c60c737790a11760e8edbcab/packages/foundation/modeling/workflow/src/WorkflowRunner.ts#L470-L485),
a submission read a draft, ran an action and then recorded the transition. During the action,
a second submission could read the same draft. Approval and denial both ran their actions and
both returned `Finished`. Only one step survived. Neither possible order of those two calls
can explain two successes. The first would have ended the run.

[PR #2078](https://github.com/beep-effect/inventory-import/pull/2078) gave each run a permit.
The [regression tests](../../../packages/foundation/modeling/workflow/test/WorkflowAgreement.test.ts)
hold approval inside its action and start a duplicate approval and a denial. A different run must
finish before the test releases approval. That last condition catches a tempting repair that
puts every run behind one lock. The tests cover both runners and interruption of the first caller.

## Two messages with one winner

On 2026-12-16 I repeated the earlier in-memory experiment on
[`c63f3c2416`](https://github.com/beep-effect/inventory-import/commit/c63f3c24168a11371b49c8a002d59d2dd759bf87).
The workflow package had no diff against [the merge](https://github.com/beep-effect/inventory-import/commit/e90b10523ff4551dbd286c70b944316e4fb79c1c).
In that package `bun run test` passed all 40 tests in eight files. The following observations
come from a separate one-off probe run through Bun's standard input. No external service received a message.

1. Give each case a fresh catalogue, definitions and runner. Try both `layerMemory` and
   `layerEngine` with Alchemy's `InMemory`. Save a workflow with two terminal destinations.
   From Draft, approve runs publish then notify and leads to Approved. Deny runs publish
   and leads to Denied. Both events decode successfully. There are no guards.
2. Have publish append the event name to a separate list. Start approval in a fiber.
   For the early failure, stop it just before the append. For the other cases stop it
   inside notify. Signal entry and await release with two Effect `Deferred` values.
3. In one schedule start denial while approval waits, then release it. In the other,
   release approval, wait for its exit, then submit denial. At release, either continue
   normally or inject a defect with `Effect.die` in the waiting action.
4. Collect both exits, read the list and call `read` for the step events and state.
   Each row held for both schedules on each runner, 12 cases in all.

| Fault in approval | Approval exit | Denial exit | Recipient saw | Step events | Final state |
| --- | --- | --- | --- | --- | --- |
| None | Finished | Refused | approve | approve | Approved |
| Before publish appended | Failed | Finished | deny | deny | Denied |
| In notify after the append | Failed | Finished | approve, deny | deny | Denied |

Here "Failed" means the fiber exited with failure. A refusal is a successful call returning
`Refused`. The last row still occurs when the calls never overlap. Removing concurrency
from the example separates partial failure from the race.

Both runners call [`offer`](https://github.com/beep-effect/inventory-import/blob/c63f3c24168a11371b49c8a002d59d2dd759bf87/packages/foundation/modeling/workflow/src/WorkflowRunner.ts#L116-L138).
It runs the actions before replacing the snapshot. A defect in notify leaves the original
draft available for denial. The separate list still holds approval. The step list describes
the snapshot. The [engine journal test](../../../packages/foundation/modeling/workflow/test/EngineRunner.test.ts)
covers resuming an execution with a stored failure. This experiment sent a different event
and did not inspect the journal, restart a process or test durable delivery.

A recipient who acts on a final approval could now act on both outcomes. A recipient who
treats the first message as provisional might safely wait. The [builder brief](../../builder-runtime/BRIEF.md)
leaves real domain actions to the domain. The list alone cannot tell us which promise a recipient has.

## What the pilot can now conclude

[Benjamin chose a promise for this fixture](../decisions/2026-12-16-final-messages.md) after seeing
the observations. Treat each publication in the last row as final for the same decision.
That row violates the promise. As a control, label the approval provisional and the denial final.
The two messages alone then give no evidence of conflicting final decisions. This control is
proposed for the pilot. The probe recorded event names only.
