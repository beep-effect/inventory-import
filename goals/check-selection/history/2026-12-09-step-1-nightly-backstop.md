---
type: History
title: check-selection step 1, the nightly backstop
description: What step 1 built (a forced run of everything on main in ci.yml at 03:17 UTC, the merge gate reading the night as main red, the red night's issue, a merge group's base held to main), Benjamin's three answers, the fixes after the first CI run and review, and what was checked.
---

# Step 1: the nightly backstop

Built on branch `check-selection/step-1-nightly-backstop` from `main` at 08107df74 (ci-plan's step 3b, #1435).

## What was built

- **The night is a run of `ci.yml`.** `ci.yml` takes `workflow_dispatch`, and its plan reads `schedule` and
  `workflow_dispatch` as events of its own (`PlanEvent` in `CiPartition.schema.ts`; the census's `CiEvent` is
  unchanged, so the census still counts its three events and passes these over). Both allocate every partition. Every
  turbo step forces on them: the laws and the other parts by the expression the merge group already forces by, with
  the two events added; the model's proofs, fold, sample of mutants and search by an expression of their own, so the
  merge group and the push still do not force them. The night reads the shared cache's settings as a pull request
  does and writes nothing to it; forced, it replays nothing either. It starts at 03:17 UTC (`17 3 * * *`), five hours
  before the proofs' nightly, and again on request: `gh workflow run ci.yml --ref main`.
- **A red night is `main` red, by the gate's own path.** `pr merge` reads `main`'s last finished push run as before
  and, beside it, `main`'s last finished nightly run (the later of its last `schedule` and last `workflow_dispatch`
  run, a cancelled one passed over: `MergeGitHub.nightRun`). `MergeInput.night` holds it, and `mergeVerdict` refuses
  on a red job of either, unless the pull request names the job on a `Mends main: <job>` line: the same sentence and
  the same mend as a red push. A later green push does not clear a red night; a green night does, scheduled or asked
  for again after the repair. Each read pages through GitHub's list of `main`'s finished runs of the event until one
  that was not cancelled or skipped. Where the gate checks the merge itself (no merge queue), it reads both runs again
  after that check passes, so a night that went red during it still refuses.
- **The red night's issue.** The job `night` of `ci.yml` runs after every other job on a `schedule` or
  `workflow_dispatch` run of `main` that has a failed job, and calls `bun run beep ci night-red`: the run's red jobs
  (read from GitHub), the pull requests merged since the last green night (the head of the last passing `schedule` or
  `workflow_dispatch` run of `ci.yml` on `main`, and the `Merge pull request #<n>` subjects after it in git's
  first-parent history), commented on the open issue labelled `main-nightly`, or opened as "The nightly run of
  everything on main is red". `ci nightly-failed` and `ci night-red` share the comment-or-open step.
- **A merge group's base is `main`.** `planBase` gives `origin/main` for a merge group and the step's base for any
  other event, and `ci plan` reads the change against it. Today a merge group reads no change (it runs every
  partition), so the rule changes no run; it holds the base for when the group asks the profile, as
  [the merge group proves](../../../explorations/check-selection/decisions/2026-12-05-the-merge-group-proves-and-main-replays.md)
  decides. `CiPlan.test.ts` holds it: a stacked group's `HEAD^1` (the group ahead's head) gives way to `main`.
- `ci.yml`'s fingerprint in `PrePushWorkflows.data.ts` is the new file's. The pre-push plan runs no `schedule` or
  `workflow_dispatch` job, so it is unchanged. `docs/commands.md` is regenerated.

## Benjamin's answers

Asked by dialog on 2026-12-09, each written in the exploration's decisions:

- [Only a green night clears a red night](../../../explorations/check-selection/decisions/2026-12-09-only-a-green-night-clears-a-red-night.md), as recommended and as built.
- [A red night stops merges at the gate alone](../../../explorations/check-selection/decisions/2026-12-09-a-red-night-stops-merges-at-the-gate-alone.md), as recommended and as built: groups already queued land on their own proof.
- [The night starts at 03:17 UTC](../../../explorations/check-selection/decisions/2026-12-09-the-night-starts-at-03-17-utc.md), as recommended: five hours before the proofs' nightly, so the two do not compete for runners. The dialog first recorded 08:23 UTC by mistake; Benjamin corrected it in chat the same day.

## After the first CI run and review (#1458, at 4f293cb14)

- CI was red on two jobs; every test file passed. The documentation laws refused the lead of `PlanEvent`, which did
  not read as its annotation; the type check's Effect diagnostics asked for `Effect.succeedNone` in `Ci.test.ts` and a
  pipe in `PrMerge.test.ts`. All three are fixed.
- CodeRabbit's four threads: the lead (fixed, as above); the gate's reads stopping at twenty runs (fixed: paged); the
  gate not reading `main` and the night again after its own check (fixed); the label dropped on the issue `ci
  night-red` opens (declined: issue 7, "The nightly proofs failed", was opened by `github-actions` under the same
  token and permissions with its `proofs-nightly` label, which GitHub created at that second, so the label is kept
  and made when missing).

## What was checked

On a host another lane had first claim on, so no suite, type check, lint or law was run here: hosted CI on the pull
request is the check of all of it.

- `bun run beep ci plan HEAD^1` with `GITHUB_EVENT_NAME` set to `schedule`, `workflow_dispatch` and `merge_group`: each
  printed "13 of 13 partitions allocated", "a schedule event runs every partition" and so on. An unknown event is
  refused.
- `bun run beep ci night-red` off a runner stops on `GITHUB_SERVER_URL is not set`; `--help` prints its description.
- `gh run list --workflow ci.yml --branch main --event push --status success --json databaseId,headSha` answers the
  fields the two new reads decode; the same for `schedule` lists nothing yet.
- `bun run beep docs commands --write` and `bun run format` on every changed file.

## What was not checked

- Before the review round none of the tests written here was run; hosted CI then passed every test file of the CLI at
  4f293cb14. The ones written first were: `PrMerge.test.ts` (a red night refuses, a mend passes, a green night
  merges), `PrMerge.property.test.ts` (no merge or queue past an unmended red night), `CiPlan.test.ts` (the stacked
  group's base, the two night events), `Ci.test.ts` (`ci night-red` opens with the red jobs and the merges since the
  last green night, and comments when no green night is known), `SharedCacheWorkflow.test.ts` (the night forces and
  reads), `DeployWorkflow.test.ts` (the triggers).
- No night has run: the acceptance's "a night made red on purpose shows the gate refusing `bun run beep pr merge` and
  the issue naming the check and the merges since the last green night" waits for the merge and a dispatched night.
- Whether GitHub creates the `main-nightly` label when the first issue is opened with it was not checked.
- The brief's "the rule that skipped it is off until repaired" is not built: no rule skips a check yet whose switch
  could be turned off; it belongs with the rules of step 4.

## Rehearsal proof (2026-12-10)

- **First forced green night:** `#1458` merged as `7ee08320c4` (2026-12-09 21:07 UTC); dispatched run `48405645461`
  passed every forced job on `main`.
- **Rehearsal input:** `#1535` added `rehearse_red` to `ci.yml`'s `workflow_dispatch` (Benjamin's decision
  `2026-12-09-the-red-night-is-rehearsed-by-a-dispatch-input.md`) and merged as `31966c0021` (2026-12-10 03:09 UTC).
- **Red night:** dispatched once at 2026-12-10 03:47:03 UTC in an empty-queue window (`a7003601`, run `48466984479`).
  Settled `failure` at 04:02:26 UTC on `A night made red on purpose` (24 other jobs passed, 3 skipped).
- **Issue opened:** `#1559` (`main-nightly`, opened at 04:02:22 UTC), naming run `48466984479`, the failed job
  `"A night made red on purpose"`, and the 41 pull requests merged since the last green night (`7ee08320`).
- **Gate refused:** `bun run beep pr merge 1565 --head 3db5935552095f5a77607f76f1ee37819faf552c` exited `1` with
  `main's nightly run of everything is red on "A night made red on purpose" (run 48466984479, on a7003601)`.
- **Cleared:** dispatched a green night at 04:07:13 UTC (`61e8983749`, run `48469535267`), which completed `success` at
  04:30:45 UTC; closed `#1559` with the clearing run link.
