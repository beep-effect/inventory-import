---
type: Brief
title: Brief
description: A change is proved once, a run starts with one cheap job that plans the rest, a law runs only when the change touches what it reads, and the local commands run that first job and nothing heavier.
---

# Brief

Signed. Benjamin said [it matches](decisions/2026-12-05-the-check-selection-brief-matches.md) on 2026-12-05. It is
written from the answers he gave by dialog that day, each a file in [decisions](decisions/).

Amended the same day, after signing: [ci-plan](../../goals/ci-plan/SPEC.md) landed on `main` while the questions
were asked and holds the census, the forced run at the merge group and the plan job. Benjamin chose that
[this goal builds on ci-plan](decisions/2026-12-05-check-selection-builds-on-ci-plan.md) and keeps only what it
lacks. The Sketch below is the whole design; the Map says which part is whose.

## Problem

Benjamin wants a change to run only the checks it can fail, locally and in CI, as beep-effect does or better: faster
CI, no wasted compute, a shorter time to certainty ([capture](CAPTURE.md)).

Measured on 2026-12-05 ([report 02](research/02-what-this-repository-runs-today.md)), a green pull request takes a
median 39.6 minutes from push to both required gates (p90 82.4) while its longest job takes 8.2. The classifier
(`beep check profile`) already skips whole jobs on the workspace graph, and beep-effect's finer layer skipped work on
2.4% of heads ([report 01](research/01-how-beep-effect-selects-checks.md)). The time and the compute go to four
other places:

| Where | Size |
| --- | --- |
| Runs cancelled by a newer push, each after thirteen runners started | 625 of 994 runs, about 23,900 job-minutes a day |
| The push to `main` re-running, forced, the tree its merge group just ran | about 8,500 job-minutes a day |
| Merge groups that never ask the classifier | about 2,300 job-minutes a day |
| Root laws run whole on every change | 7.5 minutes a run; a documents-only run takes 6 to 12 minutes against a decided 3 |

The pool was nearly full that day, so a job waited a median 13.4 minutes for a runner. Compute wasted is time to
certainty lost.

## Appetite

One goal of seven steps in the decided order, built on ci-plan's first three, each step its own pull requests and each measured against the week
before it. Building starts after check-footprint's open pull requests on `ci.yml` have merged
([decision](decisions/2026-12-05-graduate-now-and-build-after-check-footprints-pull-requests.md)). The first step
is workflow changes only; the third holds most of the new code.

The targets ([decision](decisions/2026-12-05-the-targets-are-ten-and-twenty-minutes-and-three-for-documents.md)):
from a push to both required gates, a code change in a median 10 minutes and a p90 of 20, a documents-only change in
3, over a week of real runs; billed job-minutes for each merged pull request halved.

## Sketch

**One selector.** Every check declares the files it reads. A check runs when the diff touches one, directly or
through the workspace graph. Change kinds are marks computed from that answer, for reading and querying; no gate
reads one ([decision](decisions/2026-12-05-inputs-and-the-graph-select-and-kinds-are-labels.md)).

**A run in two stages.** One job classifies the change and runs the laws it touches. It writes a plan: the jobs and
tasks this change needs, and each job left out with its reason. Only the planned jobs take runners. The two required
gates read the plan and pass only when every planned job succeeded
([start](decisions/2026-12-05-a-run-starts-with-one-cheap-job.md),
[plan](decisions/2026-12-05-the-first-job-writes-a-plan-and-only-planned-jobs-start.md)).

```text
push ─▶ first job: classify, laws the change touches ─▶ plan ─┬─▶ planned jobs only ─┬─▶ gates read the plan
        (one runner; a superseded or refused push ends here)   └─▶ marks on the PR    ┘
```

**Proof once.** The merge group proves the tree that lands, and asks the same selector against `main`. The push to
`main` replays the group's results from the shared cache and writes it. Each night a forced run of everything on
`main` is the backstop; when it is red the merge gate stops merges, an issue names the check and the pull requests
merged since the last green night, and the rule that skipped it is off until repaired
([proof](decisions/2026-12-05-the-merge-group-proves-and-main-replays.md),
[red night](decisions/2026-12-05-a-red-nightly-run-counts-as-main-red.md)).

**Laws by what they read.** A law runs only when its declared inputs changed. A law that judges one file at a time
checks the changed files against `main`'s ledger; a law that reads the whole repository runs whole when touched
([decision](decisions/2026-12-05-a-law-runs-when-its-inputs-changed-and-file-laws-by-file.md)).

**A shorter run-everything list.** A manifest is a change to its own workspace, read on the union of `main`'s graph
and the branch's. `bun.lock` reaches the workspaces whose resolved packages changed. Only the classifier's rule
files run everything. The root `decisions/` and markdown under `.agents/` are documents
([decision](decisions/2026-12-05-the-run-everything-list-narrows-on-all-four-paths.md)).

**Local is the first job.** `check:changed` and the pre-push hook run what CI's first job runs. Tests, proofs and
builds are CI's ([decision](decisions/2026-12-05-local-runs-the-first-stage-only.md)).

## Rabbit holes

- **Who writes the cache.** The merge group writes it too
  ([decision](decisions/2026-12-05-the-merge-group-writes-the-shared-cache.md)); pull requests never do. The write
  token reaches a job only on the `merge_group` event, and the push's replay rate is measured before its forced run
  is removed.
- **A stacked group's base.** Up to five groups build at once, each on the one ahead. The selector's base for a
  group is the group ahead, or `main` when none is ahead. That group's own run checks what it brought, and GitHub
  builds the later groups again when one ahead is dropped. This brief first said `main`
  ([decision](decisions/2026-12-29-a-merge-group-is-compared-with-the-group-ahead-of-it.md)).
- **Per file by proof.** A law is per file only when its verdict on a file reads nothing else. Each law claimed as
  per file is shown so by running it both ways over history; one that fails the comparison runs whole.
- **The fifteen laws that name no inputs.** They read every file under the root. Each gets inputs or stays on every
  change, by name.
- **The gates and a job that never reported.** A gate must tell "not planned" from "planned and never started". The
  plan is the only evidence of the first, and it comes from a job that succeeded.
- **The first job's length.** Until the laws are scoped it carries all of them, about 7.5 minutes, in front of every
  green run. The order puts proof once first so the pool is free before this is felt, and the laws right after.
- **A skip is replayed before it is enforced.** Every new rule that leaves a check out is run over merged pull
  requests with `beep check replay` first, as change classification round three requires; that part stands.

## No-gos

- No table of change kinds that selects, no change atoms, footprints or refinements.
- No label a gate reads, and no label that gates heavy checks.
- No local receipt that CI trusts.
- No check, law, test or proof removed or loosened. What changes is when each runs.
- No new runner pool and no paid plan change.
- Nothing of check-footprint's steps redone: the cost of a single check is its subject.
- No change to what a document is, beyond the two folders decided.

## Map

One goal, [check-selection](../../goals/check-selection/SPEC.md)
([decision](decisions/2026-12-05-one-goal-check-selection.md)), steps in the decided order
([decision](decisions/2026-12-05-proof-once-is-the-first-slice.md)).

| Step | What | Built on |
| --- | --- | --- |
| 0 | The "before" week | ci-plan's `bun run beep ci census` (its step 1); time by class and the counts for each merged pull request are NET-NEW in it |
| 1 | The backstop: a nightly forced run on `main`, a red night as `main` red, a stacked group planned against the group ahead | `proofs-nightly.yml`, the merge gate in the CLI's `pr merge`, ci-plan's plan (its step 3); the nightly full run and its issue are NET-NEW. The forced run at the merge group and the replaying push are ci-plan's step 2 |
| 2 | The laws in the plan's stage, gates that read the plan, the plan as the pull request's marks | ci-plan's `CiPlan` and plan job, the `check` and `model` gate jobs of `ci.yml`; the marks command is NET-NEW (`bun run beep pr marks` is decided in change-taxonomy, not built) |
| 3 | Laws by input and by file | the law tasks of `packages/tooling/tool/cli/turbo.json`, `CheckLaws.command.ts`, the ledgers in `packages/tooling/tool/cli/ledgers/`; per-file runs of a law and the both-ways comparison are NET-NEW |
| 4 | The run-everything list narrows | the always-run list and documents table in `CheckProfile.schema.ts`, ci-plan's partition table, `beep check replay` (`CheckReplay.schema.ts`); reading `bun.lock` per workspace is NET-NEW |
| 5 | The local commands run the first stage | `CheckChanged.command.ts`, the pre-push hook and `ci preflight` in `Ci.command.ts`, `docs/publication.md` |
| 6 | The "after" week against the targets | step 0 |

Later, when the targets are met: selection of tasks inside a job by the diff where the cache's replay still costs
minutes (`rest` replays 89% and takes 3.1), and the change classes as a closed list, in
[change-taxonomy](../change-taxonomy/README.md).
