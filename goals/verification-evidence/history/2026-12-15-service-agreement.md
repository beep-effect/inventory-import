---
type: History
title: What each pilot can detect
description: Workflow and catalog counterexamples, the checks that see them, the inputs they depend on and the limits of the two service comparisons.
---

# What each pilot can detect

[Steps 1 and 3](../PLAN.md) start from the repository at `a479aec052`. The checks below run from
the root. The last column identifies inputs to track beyond the test itself. Both pilots also depend
on the test runner, its configuration, the lockfile and the code those inputs load.

| Risk and failing example | Check | Kind and limit | Inputs |
| --- | --- | --- | --- |
| A save accepts Held when the only edge into it leaves Approved, an ending state. | `bun run --cwd packages/foundation/modeling/workflow test WorkflowAgreement.test.ts CheckDefinition.test.ts` | Examples compare the graph check with the reducer, including an alternative route to Held. | Definition schema, graph walk, reducer, snapshot |
| A refused or malformed event poisons the next valid submission. An accepted transition records its destination as its origin. | `bun run --cwd packages/foundation/modeling/workflow test` | The runner trace checks exact observations. The reducer properties sample inputs. Two runners can share a reducer defect, so the suite also asserts the ordered history directly. | Event decoder, guards, runner keys, reducer, snapshot, workflow engine |
| Resume repeats an action after a defect. | `bun run --cwd packages/foundation/modeling/workflow test EngineRunner.test.ts` | Engine journal examples check failure and execution count. The memory runner exposes no journal to resume. | Activity names, journal, engine registration, action execution |
| The aggregate lets an import reopen before the walk completes. | `bun run --cwd packages/catalog/domain prove Import.prove.test.ts` | The prover checks the aggregate's command paths. It cannot establish D1 atomicity or that the projection has caught up. | Import aggregate, command guards, event folds, prover |
| The model has removed its 155 items while D1 still holds 155. A read loses an intervening edit, duplicates Activity or reopens too soon. | `bun run --cwd apps/inventory test:slow TakeBackCutOff.slow.test.ts` | Recovery examples cover the split between writes, the changed SKU and reopen. They do not cover every interruption inside the walk. | Import handlers and model, take-back walk, D1 batch, migrations, sample and read models |
| A retry under one command returns a replacement plan or exposes another organization's plan. | `bun run --cwd apps/inventory test:slow ConfirmPlanStore.slow.test.ts` | Direct comparison plus existing race, expiry and large-plan examples on both implementations. | Confirm plan values, memory and D1 stores, migrations, test database |

## What the older checks missed

At [the original workflow revision](https://github.com/beep-effect/inventory-import/commit/8f1e51a77337c2b7ad633904dd456b571e2709d9)
the terminal edge and corrected submission exposed real discrepancies. Writing the destination into
the history's origin survived the old tests. The ordered history example caught it in
[the workflow repair](https://github.com/beep-effect/inventory-import/pull/1877).

The [writer and walk trial](../../../explorations/verification-ladder/research/02-trial-1-a-quint-model-replayed-on-the-writer.md)
ran the two deleted waits against the original checks in
[the writer PR](https://github.com/beep-effect/inventory-import/pull/1521) and
[the walk PR](https://github.com/beep-effect/inventory-import/pull/1522). Both passed those checks.
Bounded trace replay caught the missing waits. At `243c19a9d` the
[interruption trial](../../../explorations/verification-ladder/research/05-trial-4-a-take-back-stopped-midway.md)
split D1's batch and observed a recorded take-back with all 155 items left. A second press could not
repair it. The [subsequent readback](../../take-back-agreement/history/2026-12-10-an-import-in-the-split.md)
at `6fd3a4c64` documents the distinct, recoverable gap between the model and D1. Those observations
belong to their recorded revisions. They do not certify the current tree.

## Replaying the comparisons

The [comparison](../../../packages/foundation/testing/layer-tests/src/FirstDivergence.ts) in
`cfa918ac6d` reports the first unequal operation, including a missing or extra one. Each scenario
runs with fresh layers. Neither pair permits an observable difference on the shared operations.

- [Workflow](../../../packages/foundation/modeling/workflow/test/WorkflowAgreement.test.ts) submits
  false, malformed input, true and true again. The first two leave Draft untouched. The third records
  one Draft to Approved step and one action. The fourth leaves both counts unchanged. Doubling the
  action in the engine catalog first differs at operation 3, the corrected submission. Substituting
  the earlier refusal or corrupting only the saved step in the recorded trace also differs at 3.
  The focused workflow command with `WorkflowAgreement.test.ts` passed five tests locally on this
  change before rebasing onto `99e850a7ad`.
- [Confirm plans](../../../apps/inventory/test/server/ConfirmPlanStore.slow.test.ts) delivers the
  first plan, a duplicate, a conflicting plan, another tenant's plan and a late retry. A planted
  response that returns the conflicting plan first differs at operation 3 even though both reads
  are still correct. This control changes the observation only. The clean comparison uses the
  actual memory store and migrated local D1.

## Hosted results

[PR 1907](https://github.com/beep-effect/inventory-import/pull/1907) merged at
[`ea273f8cbe`](https://github.com/beep-effect/inventory-import/commit/ea273f8cbe6148f5539cdf04e65b7ad56508b180)
after [the merge queue run](https://github.com/beep-effect/inventory-import/actions/runs/49610542438)
passed. The two earlier PR jobs below checked `61a9f5d78e`, the prospective merge of `9fd1be5eab`
into `a3762a17d7`. The queue later tested a different tree when main advanced.

- [The workflow and comparison tests](https://github.com/beep-effect/inventory-import/actions/runs/49603890666/job/152755890378)
  passed all five agreement cases, three engine cases, seven definition cases and two tests of
  the first divergent operation. The comparison's executable example passed too.
- [The first group of app tests](https://github.com/beep-effect/inventory-import/actions/runs/49603890666/job/152755890392)
  passed all 15 confirm-plan cases, including the comparison against D1 and the conflicting retry.
  The D1 run used the test database.

The queue and the subsequent push to main both checked `ea273f8cbe6148f5539cdf04e65b7ad56508b180`,
tree `726a6c1dd202f3640efa6147d3d04e6d4a0b6a76`. The queue ran the workflow and app tests with the cache
disabled. The push to main reported cache hits for the same task hashes, `51e8f8b74430318c`
and `76fe1a123cc07112`, respectively. Count each comparison once.

| Cases | Merge queue | Push to main |
| --- | --- | --- |
| Five workflow comparisons, three engine cases, seven definition cases, two divergence cases and one example | [Workflow in queue](https://github.com/beep-effect/inventory-import/actions/runs/49610542438/job/152781392213) | [Workflow on main](https://github.com/beep-effect/inventory-import/actions/runs/49615282975/job/152796829874) |
| Fifteen confirm-plan cases | [D1 in queue](https://github.com/beep-effect/inventory-import/actions/runs/49610542438/job/152781392388) | [D1 on main](https://github.com/beep-effect/inventory-import/actions/runs/49615282975/job/152796830326) |

## Verification on the proposed merges

The jobs below ran `bun run beep check verification --base HEAD^1`, selected both packages and passed
the invariant, refusal and recovery checks for each. Workflow caught `history-origin` and catalog
caught `reopen-still-taken-back`. The checkout logs identify the tested commits. The GitHub Git
commit records give their trees, each equal to its PR head's tree.

| Hosted job | PR head | Checked commit | Checked tree |
| --- | --- | --- | --- |
| [Domain enrollment](https://github.com/beep-effect/inventory-import/actions/runs/49615449838/job/152797578506) | `0d07c5be82` | `c789f73ed6aec56ad810edfc0956ad4ad6e58363` | `039f48ac23dc6b62200aafab1db19813405949f1` |
| [Goal claims](https://github.com/beep-effect/inventory-import/actions/runs/49615559711/job/152798004508) | `aff3aa0b23` | `f3827936d6e6af7115b1146b0eb483b0588a0b57` | `9e1c9afe14372623fabe6f05f6e35cee94b632a6` |
| [Enrollment after the push width correction](https://github.com/beep-effect/inventory-import/actions/runs/49618570957/job/152811185100) | `057f2b48aa` | `49bcf3404ffe709c38ea97bd89809b5e7c9deaab` | `b60e2b05f8429a363bcaae3ac7922e93b800cfa5` |
| [Claims after the attempt and step checks](https://github.com/beep-effect/inventory-import/actions/runs/49618813388/job/152809684737) | `29d29619b1` | `fadb476e23548575b84ed0bfacfc387217c8ef95` | `05f3ae5e02aab3d4a11dc46cb750a2ac462a8e98` |
| [Enrollment after the pressure merge](https://github.com/beep-effect/inventory-import/actions/runs/49629980046/job/152849206705) | `45ade8105d` | `ea2f6ece8ee5180b59b7315078523c44b37bb8c1` | `84888addf34651f80a27d0eff706a56e0f35cd6f` |
| [Claims against the enrollment branch](https://github.com/beep-effect/inventory-import/actions/runs/49621855745/job/152821264092) | `f5f2384273` | `95ee3b648cbcb59b65cc457d964aaf24ebfab281` | `26c09b8c00991cb85f4e7a0c21d19eb22b2536f3` |

These runs show the affected checks on the PRs. The completion command requires a separate full
verification on a push to main.

## Hosted counterexamples and their limits

On `49bcf3404f`, [the first CLI group](https://github.com/beep-effect/inventory-import/actions/runs/49618570957/job/152811185688)
passed five verification cases and 54 creation cases. The pricing fixture refused a missing recovery
obligation, a deleted invariant test and a surviving `drop-price` mutation. Removing enrollment or
giving a skipped case the title of a passing case also failed. The generated package entered the
registry only after its runner detected the fault. The selection case skipped an unrelated workspace
and ran on edits to a transitive dependency, the test or the checker. The fixture controls the
runner's response. The two pilot runs above use real tests.

The [diagnostic tests](https://github.com/beep-effect/inventory-import/actions/runs/49619808131/job/152813814318)
checked `cfd82def971238eca268a3944cda2f2dcd0a83ed`, tree `5a6756fc2cc761686ad22b405be2ca21e411cab2`.
All eight pressure cases, eight by-file cases and 27 hook-command cases passed. A refused edit recorded
the first correction in its reply. The two reduced failing edits and their repairs agreed with the full
checks. Those timings cannot supply a week of ordinary edits.

The [agent-record tests](https://github.com/beep-effect/inventory-import/actions/runs/49620998307/job/152819242930)
checked `813c05b4b5e9c85575a1b143724d0465c0964422`, tree `f20d9ffc90137a6eabe903ed84095f2331074904`.
Six settlement, two replay, three proposal and two command cases passed. A positive rework mark
without supporting rows and a negative mark with rows both left rework unknown. A separately
observed main failure still counted. The forge and clock were fixtures.

The [enrollment tests](https://github.com/beep-effect/inventory-import/actions/runs/49629980046/job/152849207144)
again passed five verification cases and 54 creation cases on `ea2f6ece8e`.
The [claims tests](https://github.com/beep-effect/inventory-import/actions/runs/49621855745/job/152821264578)
passed 12 completion cases and four evidence cases on `95ee3b648c`. That job used the enrollment
branch as its base. Its fixture responses cannot establish either goal's current verdict on main.

The [settlement rerun](https://github.com/beep-effect/inventory-import/actions/runs/49629992796/job/152849406783)
passed the same 13 agent-record cases on `e3a7753f74228fe1f80c6834b5334416295c0d1e`,
tree `6887690ca4207aeaf5f976dddcea58f0cba6932c`. This was the proposed merge of `de3e8a4379`
into `bbf0b92391`.

## Operational evidence still outstanding

The [weekly service](../../agent-loop/history/2026-12-15-weekly-rework-budget.md) reported at most
69 distinct sessions over 13 days before rework. The fourteen-day span could not qualify and the
service skipped 196 linked merges. No qualifying prediction or settlement follows from that run.
The [partial pressure report](../../back-pressure/history/2026-12-14-step-0-week-so-far.md) ends
before the December 17 cutoff and has gaps in the edit record. Neither observation closes a window.

At 18:36 UTC on December 15, the readback on dankserver showed a completed briefing rebuild at
17:40:00 UTC and a local generation with its segments directory. The loop service ran from 17:40:26
to 17:40:48 UTC, exited successfully and reported the same thirteen-day upper bound. The timer last
triggered on December 13 and was next due December 20 at 03:20 UTC. The December 15 run therefore
cannot supply the scheduled observation. The number of qualifying cases remains unknown.
