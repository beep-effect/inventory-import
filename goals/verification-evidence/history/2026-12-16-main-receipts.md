---
type: History
title: When a passing check goes stale
description: Both pilot reports identified a passing run on main. The completion command then refused it after the recovery test, service and CI workflow changed.
---

# When a passing check goes stale

[PR 1912](https://github.com/beep-effect/inventory-import/pull/1912) merged at
`d220f3141dc8663740cf0a13d55a9e0e6b16a5ae`. [Steps 4 and 5](../PLAN.md) now use the
[same registry](../../../verification/criteria.json) to show the result and decide whether
it still applies. The [enrollment guide](2026-12-15-claims.md#enrollment-and-recovery)
covers adding a claim, rerunning it and rolling enrollment back.

## Two live refusals on December 16

With main at `11b5d91ab98fc7f7d5137d4423f951c41d2c9754`, I ran
`bun run beep goals evidence workflow-table` and `bun run beep goals evidence take-back-agreement`.
Both found [the full domain check](https://github.com/beep-effect/inventory-import/actions/runs/49749572821/job/153258020625)
on push 49749572821, attempt 1. GitHub Actions resolved the Fleet workflow and checked out
`2743357d843f16fba0d39dcb6a378d1062c548cd`, tree `93a5fac3f772b5c49371550ac4bda6cdef7cf960`.
The job ran `bun run beep check verification`. Both domains passed all three obligations
and caught their planted faults.

| Criterion | Recorded job | Inputs compared with Git | Completion command and exit |
| --- | --- | --- | --- |
| `workflow-action-journal` | success | All five blobs matched. The wider dependency digest changed. | `bun run beep goals done workflow-table` exited 1 |
| `take-back-split` | success | Five of seven blobs matched. The recovery test and service changed. | `bun run beep goals done take-back-agreement` exited 1 |

Each command named its criterion, the checked revision and the job, then reported
`stale inputs, rerun CI on main`. The goal checklists had stayed checked. For the workflow
pilot, even an unchanged package could not establish that its dependencies were unchanged.
The [Fleet workflow](../../../.github/workflows/fleet-ci.yml) itself changed between revisions.

## Reproducing the comparison

Read each blob with `git rev-parse <revision>:<path>`. The pilots share the first two inputs.
The [test and service edit](https://github.com/beep-effect/inventory-import/commit/3d236afe2f8d5b7f2e3875257777b52f8dde5ba7)
changed how both construct headers. The report refuses stale evidence even when an edit
appears to preserve behavior.

| Input | Git blob on the checked revision | On main at `11b5d91ab9` |
| --- | --- | --- |
| [Criteria](../../../verification/criteria.json) | `b1835bcd82b71e7db4140bbf9b2463c82314d149` | unchanged |
| [Domains](../../../verification/domains.json) | `ccb3913bcb6f8fb0f437063bf1b3cd4e823ac39f` | unchanged |
| [Workflow obligations](../../../packages/foundation/modeling/workflow/test/verification.json) | `deb878cb43dd22e14e554db21f6db7f4199098d5` | unchanged |
| [Journal test](../../../packages/foundation/modeling/workflow/test/EngineRunner.test.ts) | `73742a896441d722f5a02d9d9ae7e42308d6c123` | unchanged |
| [Workflow runner](../../../packages/foundation/modeling/workflow/src/WorkflowRunner.ts) | `5b4c93b19898f9da2aff919da37e570d9213171a` | unchanged |
| [Catalog obligations](../../../packages/catalog/domain/test/verification.json) | `dcf9e7417eeda6143bbaf0a835ef0bf73545f233` | unchanged |
| [Interrupted write test](https://github.com/beep-effect/inventory-import/blob/d9c6a65e7974b68b7f2b43ec08a0ab5944e4464b/apps/inventory/test/server/TakeBackCutOff.slow.test.ts) | `74e3a12a68684614bcb32380168e231553ce8a15` | `9078266b07519325e07f52fab5e33dba806d8b6a` |
| [Model service](../../../apps/inventory/src/server/Models.service.ts) | `2cee2770b06054fbbdd4be9840fd221ceee6c8f6` | `e61c4ebc8000ed99ec8e391c0c9a3a3ed68b37ba` |
| [Take-back handler](https://github.com/beep-effect/inventory-import/blob/2743357d843f16fba0d39dcb6a378d1062c548cd/packages/catalog/host/src/internal/importTakeBack.ts) | `c55fbd901030d1290dcd98305870a90ce47f61e3` | unchanged |
| [Item sample](../../../apps/inventory/public/samples/items_messy.csv) | `8517e52bc4955a85819ff0dc94d497105077a14c` | unchanged |

The SHA-256 digest of the root entries outside `docs` and `goals` changed from
`b72a8390621b10d3b05852b784b3f293722b79b531a56f73ccdbacb33d533806` to
`ab83157902236e65b51d2e126f767cdb7792ee2273792894c541493f7b9d912c`.
I reproduced both digests from the NUL-delimited output of `git ls-tree -z`.

## Rerunning on changed inputs

[The queue job](https://github.com/beep-effect/inventory-import/actions/runs/49752975821/job/153272573855)
ran six evidence cases and twelve completion cases on `11b5d91ab9`. All passed.
The [fixture](../../../packages/tooling/tool/cli/test/GoalEvidence.test.ts) uses real commits
and simulated GitHub responses. An unrelated Markdown note retained the pass. Editing code,
a test or an unknown dependency invalidated it. Each new run on the changed revision restored
the pass. The [other controls](2026-12-15-claims.md#fixture-evidence) cover missing or
unavailable sources, failed and unrelated jobs, manual observations and an unenrolled goal.

[Domain verification in the queue](https://github.com/beep-effect/inventory-import/actions/runs/49752975821/job/153272573505)
also ran both pilots on `11b5d91ab9`, tree `a6da91e37868385ef1e1591446af2bc00361d354`,
and caught `history-origin` and `reopen-still-taken-back`. The reader requires a completed
push on main. At the time of the refusals, the [main run](https://github.com/beep-effect/inventory-import/actions/runs/49756698765)
was pending. Reread both reports before closeout and check that each has no problems.
