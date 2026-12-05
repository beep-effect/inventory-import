---
type: Goal
title: "check-selection"
description: A change is proved once, a run starts with one cheap job that plans the rest, a law runs only when the change touches what it reads, and the local commands run that first job; a code change is certain in a median of 10 minutes and a documents change in 3.
status: active
from: explorations/check-selection
---

# `check-selection`

Benjamin asked on 2026-12-05 for a change to run only the checks it can fail, locally and in CI, as beep-effect does
or better. The [brief](../../explorations/check-selection/BRIEF.md) is signed; [PLAN.md](PLAN.md) has the steps.
Written and not started: building waits for check-footprint's open pull requests on `ci.yml`
([decision](../../explorations/check-selection/decisions/2026-12-05-graduate-now-and-build-after-check-footprints-pull-requests.md)).

## Objective

1. **A change is proved once.** The merge group proves the tree that lands, selected against `main`, and writes the
   shared cache. The push to `main` replays. A forced run of everything on `main` each night is the backstop, and a
   red night stops merges.
2. **A run starts with one job.** It classifies the change, runs the laws the change touches and writes a plan. Only
   the planned jobs take runners. The two required gates pass only when every planned job succeeded.
3. **A law runs when the change touches what it reads.** A law that judges one file at a time checks the changed
   files against `main`'s ledger.
4. **Four paths stop running everything**: a manifest, `bun.lock`, the classifier's files that are not rules, and the
   root `decisions/` and markdown under `.agents/`.
5. **The local commands run the first job** and nothing heavier.
6. **The numbers.** From a push to both required gates, over a week of real runs: a code change in a median of 10
   minutes and a p90 of 20, a documents-only change in 3; billed job-minutes for each merged pull request halved.

## Non-goals

- No table of change kinds that selects, no change atoms, footprints or refinements. Kinds are computed marks.
- No label a gate reads, and no label that gates heavy checks.
- No local receipt that CI trusts.
- No check, law, test or proof removed or loosened.
- No new runner pool and no paid plan change.
- Nothing of check-footprint's steps redone.
- No selection of tasks inside a job by the diff, and no closed list of change classes: both are "later" in the
  brief.

## Constraints

- **One selector.** Every check declares the files it reads; a check runs when the diff touches one, directly or
  through the workspace graph. The first job, the merge group, the marks and the local commands ask the same pure
  function over a schema, as `CheckProfile.schema.ts` is today.
- **Unreadable runs everything; a crash is red.** A skip follows only a plan that a succeeded job wrote.
- **A gate never accepts a skip on trust.** It tells "not planned" from "planned and never reported" by the plan.
- **A pull request cannot loosen its own rules.** A change to the rule files or to a workflow that asks runs
  everything; a manifest is read on the union of `main`'s graph and the branch's.
- **A skip is replayed before it is enforced.** Each new rule that leaves a check out is run over merged pull
  requests with `bun run beep check replay` and finds no job it would have skipped that was red.
- **A law is per file by proof.** It is run both ways over history; one whose verdicts differ runs whole.
- **A merge group's base is `main`**, never the group ahead of it.
- **The cache's write token reaches a job only on `merge_group` and on a push to `main`.**
- **A step that changes a run's cost merges only after the week before it is recorded.**
- Schema first, then the command, then the workflows. Commands only, never a script.

## Acceptance

- [ ] The "before" week is written in PLAN: time to both gates by class (median and p90), billed job-minutes for
      each merged pull request, runs started for each merged pull request, each with the command that counts it.
- [ ] A merge group's run shows the selector asked against `main` and jobs left out with their reasons; a group of
      one documents-only pull request runs no package task.
- [ ] The push to `main` after a merge replays: its run shows no forced task and at least 90% of its tasks read from
      the cache the group wrote.
- [ ] A pull request's job cannot write the cache: a test branch that tries is refused, read from its run.
- [ ] The nightly run forces every task on `main`. A branch that makes it red on purpose in a test repository state
      shows the gate refusing `bun run beep pr merge`, and the issue naming the check and the merges since the last
      green night.
- [ ] A pull request's run starts one job; a push superseded during it shows one runner used, read from the run.
- [ ] The plan is printed by `bun run beep check plan <base>` and decoded by the gates; its tests hold: an
      unreadable diff plans everything, a job the workflow has and the plan does not know fails the command.
- [ ] A pull request whose planned job never reports is red on its gate; one whose unplanned job is absent is green.
- [ ] A pull request carries its marks from the plan.
- [ ] Every law task names its inputs or is listed by name as reading everything; `bun run check` refuses a law
      task with neither.
- [ ] Each law run by file is listed with its both-ways comparison over history, and the count of differing
      verdicts is 0.
- [ ] A pull request that changes one file under `goals/` ends in under 3 minutes with both gates green.
- [ ] A pull request that changes one `package.json` runs that workspace and what depends on it, not everything;
      one that changes a rule file of the classifier runs everything; one that adds a file under the root
      `decisions/` is a documents run. Each read from a run, after `check replay` printed 0 for the rule.
- [ ] `bun run check:changed` and the pre-push hook run what the first job runs: a documents push and a code push
      each timed on a host, written in PLAN.
- [ ] The "after" week meets the numbers of the objective, written in PLAN beside the "before" week.
- [ ] `docs/commands.md`, `docs/publication.md`, `docs/verify.md` and `docs/standards/engineering.md` say what a
      change now runs.

## Decisions

Answered by Benjamin by dialog on 2026-12-05, in
[the exploration's decisions](../../explorations/check-selection/decisions/):

1. [The whole path to certainty](../../explorations/check-selection/decisions/2026-12-05-the-packet-covers-the-whole-path-to-certainty.md) is covered, not the classifier alone.
2. [The merge group proves and main replays](../../explorations/check-selection/decisions/2026-12-05-the-merge-group-proves-and-main-replays.md), with a nightly full run.
3. [The merge group writes the shared cache](../../explorations/check-selection/decisions/2026-12-05-the-merge-group-writes-the-shared-cache.md).
4. [A red nightly run counts as main red](../../explorations/check-selection/decisions/2026-12-05-a-red-nightly-run-counts-as-main-red.md).
5. [A run starts with one cheap job](../../explorations/check-selection/decisions/2026-12-05-a-run-starts-with-one-cheap-job.md).
6. [The first job writes a plan](../../explorations/check-selection/decisions/2026-12-05-the-first-job-writes-a-plan-and-only-planned-jobs-start.md) and only planned jobs start.
7. [Inputs and the graph select](../../explorations/check-selection/decisions/2026-12-05-inputs-and-the-graph-select-and-kinds-are-labels.md); kinds are labels.
8. [A law runs when its inputs changed](../../explorations/check-selection/decisions/2026-12-05-a-law-runs-when-its-inputs-changed-and-file-laws-by-file.md), and file laws by file.
9. [The run-everything list narrows](../../explorations/check-selection/decisions/2026-12-05-the-run-everything-list-narrows-on-all-four-paths.md) on all four paths.
10. [Local runs the first stage only](../../explorations/check-selection/decisions/2026-12-05-local-runs-the-first-stage-only.md).
11. [The targets](../../explorations/check-selection/decisions/2026-12-05-the-targets-are-ten-and-twenty-minutes-and-three-for-documents.md).
12. [Proof once is the first slice](../../explorations/check-selection/decisions/2026-12-05-proof-once-is-the-first-slice.md), and the order after it.
13. [One goal](../../explorations/check-selection/decisions/2026-12-05-one-goal-check-selection.md), and
    [the brief matches](../../explorations/check-selection/decisions/2026-12-05-the-check-selection-brief-matches.md).
