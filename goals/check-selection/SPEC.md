---
type: Goal
title: "check-selection"
description: On top of ci-plan's plan, a nightly full run backs every skip, the laws a change touches run before the heavy jobs start, a law runs only when the change touches what it reads, and the local commands run that first stage; a code change is certain in a median of 10 minutes and a documents change in 3.
status: done
from: explorations/check-selection
---

# `check-selection`

Benjamin asked on 2026-12-05 for a change to run only the checks it can fail, locally and in CI, as beep-effect does
or better. The [brief](../../explorations/check-selection/BRIEF.md) is signed; [PLAN.md](PLAN.md) has the steps.
Written and not started: building waits for check-footprint's open pull requests on `ci.yml`
([decision](../../explorations/check-selection/decisions/2026-12-05-graduate-now-and-build-after-check-footprints-pull-requests.md)).

It builds on [ci-plan](../ci-plan/SPEC.md), which owns CI's layout, and keeps only what ci-plan lacks
([decision](../../explorations/check-selection/decisions/2026-12-05-check-selection-builds-on-ci-plan.md)). The
census, the forced run at the merge group with the push to `main` replaying, and the plan job with its partition
table are ci-plan's steps 1 to 3, and nothing here builds them again.

## Objective

1. **A wrong skip is found within a night.** With ci-plan, the merge group runs only the partitions a change
   reaches, and the push to `main` replays. A forced run of everything on `main` each night is the backstop, and a
   red night stops merges.
2. **The laws run in the plan's stage.** The job that plans also runs the laws the change touches, and the heavy
   jobs take runners only after it passes. The gates pass only when every planned job succeeded.
3. **A law runs when the change touches what it reads.** A law that judges one file at a time checks the changed
   files against `main`'s ledger.
4. **Four paths stop running everything**: a manifest, `bun.lock`, the classifier's files that are not rules, and the
   root `decisions/` and markdown under `.agents/`.
5. **The local commands run the first stage** and nothing heavier.
6. **A pull request carries its marks**, computed from ci-plan's plan.
7. **Speed decides whether the goal passes.** Measure real runs from push to both required gates: the runs already
   recorded, and at least 20 answered runs of each class after the last change.
   Code must meet a median of 10 minutes and a p90 of 20 minutes. Documents alone must meet a median of 3 minutes.
   [Report the cost](../../explorations/check-selection/decisions/2026-12-24-report-the-missed-cost-target-and-judge-the-week-by-speed.md) against 89.6 billed job-minutes per merged pull request and explain the miss.
   The cost comparison does not decide completion.
   ci-plan's own target, 15 minutes at p95 on every event, stands beside these.

## Non-goals

- No table of change kinds that selects, no change atoms, footprints or refinements. Kinds are computed marks.
- No label a gate reads, and no label that gates heavy checks.
- No local receipt that CI trusts.
- No check, law, test or proof removed or loosened.
- No new runner pool and no paid plan change.
- Nothing of check-footprint's steps redone, and nothing of ci-plan's: no second census, plan, partition table or
  cache move.
- No selection of tasks inside a job by the diff, and no closed list of change classes: both are "later" in the
  brief.

## Constraints

- **One selector.** Every check declares the files it reads; a check runs when the diff touches one, directly or
  through the workspace graph. ci-plan's plan, the marks and the local commands read one source: its partition
  table and `CiPlan`. This goal adds to that table and schema and makes no second one.
- **Unreadable runs everything; a crash is red.** A skip follows only a plan that a succeeded job wrote.
- **A gate never accepts a skip on trust.** It tells "not planned" from "planned and never reported" by the plan.
- **A pull request cannot loosen its own rules.** A change to the rule files or to a workflow that asks runs
  everything; a manifest is read on the union of `main`'s graph and the branch's.
- **A skip is replayed before it is enforced.** Each new rule that leaves a check out is run over merged pull
  requests with `bun run beep check replay` and finds no job it would have skipped that was red.
- **A law is per file by proof.** It is run both ways over history; one whose verdicts differ runs whole.
- **A merge group's base is the group ahead of it**, or `main` when none is ahead. Until 2026-12-29 this said `main`
  alone ([decision](../../explorations/check-selection/decisions/2026-12-29-a-merge-group-is-compared-with-the-group-ahead-of-it.md)).
- **A step that changes a run's cost merges only after a reading from before it is recorded.**
- Schema first, then the command, then the workflows. Commands only, never a script.

## Acceptance

- [x] The "before" week is written in PLAN from `bun run beep ci census`, with the counts added to it: time to both
      gates by class (median and p90), billed job-minutes and runs started for each merged pull request.
- [x] The nightly run forces every task on `main`. A night made red on purpose shows the gate refusing
      `bun run beep pr merge` and the issue naming the check and the merges since the last green night.
- [x] A merge group stacked on another plans against `main`: held by a test of the plan command. Met as written, and
      replaced on 2026-12-29: the base is the group ahead.
- [x] A pull request's run starts one job; the heavy jobs start only after its laws pass, and a push superseded
      during it shows one runner used, read from the run.
- [x] A pull request whose planned job never reports is red on its gate; one whose unplanned job is absent is green.
- [x] A pull request carries its marks from the plan.
- [x] Every law task names its inputs or is listed by name as reading everything; `bun run check` refuses a law
      task with neither.
- [x] Each law run by file is listed with its both-ways comparison over history, and the count of differing
      verdicts is 0.
- [x] A pull request that changes one file under `goals/` ends in under 3 minutes with both gates green.
- [x] A pull request that changes one `package.json` runs that workspace and what depends on it, not everything;
      one that changes a rule file of the plan runs everything; one that adds a file under the root `decisions/` is
      a documents run. Each read from a run, after `check replay` printed 0 for the rule.
- [x] `bun run check:changed` and the pre-push hook run what the first stage runs: a documents push and a code push
      each timed on a host, written in PLAN.
- [x] The "after" reading, at least 20 answered runs of each class, meets the speed targets in objective 7. Record the
      times in PLAN beside the "before" week and report billed job-minutes per merge against 89.6 with the reason for the miss.
      Met: 27 code runs at a median of 401 s and a p90 of 702 s, 24 documents runs at a median of 146 s, and 178.8 billed
      minutes per merge with its reasons ([verdict](history/2026-12-29-the-verdict.md)).
- [x] `docs/commands.md`, `docs/publication.md`, `docs/verify.md` and `docs/standards/engineering.md` say what a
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
13. [It builds on ci-plan](../../explorations/check-selection/decisions/2026-12-05-check-selection-builds-on-ci-plan.md) and keeps only what ci-plan lacks.
14. [One goal](../../explorations/check-selection/decisions/2026-12-05-one-goal-check-selection.md), and
    [the brief matches](../../explorations/check-selection/decisions/2026-12-05-the-check-selection-brief-matches.md).
15. [Split tracks for 2026-12-17 and ~2026-12-22](../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md) (2026-12-15).
16. [Wait for organic single-file PRs through ~2026-12-22](../../explorations/check-selection/decisions/2026-12-15-wait-for-organic-single-file-prs-until-step-6.md) (2026-12-15).
17. [Runs are counted, not days](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md) (2026-12-29): no measured week. The targets stay.
