---
type: Goal
title: "check-relevance"
description: A report says how much of each merged pull request's billed minutes went to work the change could not fail; a change reaches only the tasks that read it, the plan decides the preview and the Fallow audit too, and the merged pull requests read end with at most 10% irrelevant and a documents-only change at 5 billed minutes.
status: active
from: explorations/check-selection
---

# `check-relevance`

Benjamin asked on 2026-12-09 why a change still runs checks its surface cannot affect, in CI and locally, and for a
goal that stops it. [Report 05](../../explorations/check-selection/research/05-what-twenty-merged-pull-requests-ran.md)
read the last 20 merged pull requests and the workstation's record: a one-line documents change cost about 100
billed minutes, and most of that waste is already held by [check-selection](../check-selection/SPEC.md) and
[ci-plan](../ci-plan/SPEC.md), decided and not yet built. This goal owns what they leave out
([decision](../../explorations/check-selection/decisions/2026-12-09-a-new-goal-owns-the-gaps-and-the-measure.md)).
[PLAN.md](PLAN.md) has the steps.

## Objective

1. **The waste has a number.** `bun run beep ci relevance` prints, for each merged pull request of a window, the
   billed minutes spent in jobs and tasks whose declared inputs the change did not touch, by event and by cause.
   The planning job's minutes are billed and never count as irrelevant. A task listed by name as reading the whole tree counts as reached, and its
   minutes are printed in a column of their own.
2. **Local runs are in it.** Each local check record holds the paths its change covered, and the report prints the
   local task time a change could not fail. No line is set for it yet.
3. **A change reaches only the tasks that read it.** Each kind of task (lint, format, types, test, build, proof)
   declares the files it reads, and the plan allocates a task only when the change touches one, directly or through
   the workspace graph. A root settings file reaches the task kinds that read it, not every job.
4. **One plan for every workflow a pull request starts.** The preview and the Fallow audit start only when the plan
   allocates them. A documents-only pull request starts one work runner in all (`The plan of this run`), the hold
   check and the two required aggregate gate checks aside.
5. **The numbers.** Over the merged pull requests recorded, at least 20 of them after the last change, at most 10% of
   billed minutes are irrelevant, and a documents-only change costs at most 5 billed minutes from its push to `main`,
   the merge queue included, at the median.
6. **The line is kept.** Once a week the nightly workflow runs the report and opens, or comments on, one issue when
   the week is over the line.

## Non-goals

- Nothing of check-selection's steps or ci-plan's built again: no second plan, partition table, census or nightly
  full run; not the laws by input, or what the local commands run.
- No tests selected by file inside a package.
- No check, law, test or proof removed or loosened. What changes is when each runs.
- No gate that reads the report's number, and no merge blocked by it.
- No refusal of a new task that declares no inputs: the weekly report is what keeps the line.
- No new workflow file, no label a gate reads, no new runner pool and no paid plan change.
- No line for local runs until Benjamin sets one from a report of at least 20 recorded runs.

## Constraints

- **One selector.** The task inputs, the root settings table and the two workflows are read by ci-plan's plan and
  its `CiPlan` schema. This goal adds to that table and schema and makes no second one, as check-selection holds.
- **ci-plan owns the workflows.** Its ownership of `ci.yml` extends to `deploy.yml` and `fallow.yml` for objective
  4. A step that changes a job's name or a workflow's trigger is told to ci-plan's and check-selection's owners
  before it merges, and waits for ci-plan's plan job (its step 3b).
- **A skip is replayed before it is enforced.** Each new rule that leaves a task or a workflow out is run over
  merged pull requests with `bun run beep check replay` and finds no run it would have skipped that was red.
- **A task-level skip in the merge group waits for the backstop**: check-selection's nightly forced run of
  everything on `main` (its step 1).
- **Unreadable runs everything; a crash is red.** A change the plan cannot read allocates every task.
- **A pull request cannot loosen its own rules.** A change to a task's declared inputs or to the root settings
  table runs everything.
- **A step that changes a run's cost merges only after a reading from before it is recorded.**
- **The record holds paths only**, never a file's content.
- Schema first, then the command, then the workflows. Commands only, never a script.

## Acceptance

- [x] `bun run beep ci relevance --since <date> --until <date>` prints, for each merged pull request, billed
      minutes by event, the minutes in jobs the change did not reach, the minutes in tasks it did not reach inside
      a reached job, the whole-tree column, and the week's share against the line.
- [x] The "before" week is written in PLAN from that command.
- [x] The report of the 20 pull requests of report 05 agrees with its tables on #1436 and #1438, or says why not.
- [x] `bun run beep check history` shows the changed paths of a `check:changed` run made after step 1, and the
      report prints a week of local runs.
- [x] A pull request that changes only `.oxlintrc.json` runs the lint tasks and no test, build or proof, after
      `bun run beep check replay` printed 0 for the rule: read from its run.
- [x] Every tracked root file outside a workspace is in the settings table with the task kinds it reaches or on the
      run-everything list by name. One in neither still runs everything, and the report names it.
- [x] A pull request that changes one file under `goals/` starts one work runner (`The plan of this run`) besides the
      hold check and the two required 2–3 s aggregate gate checks, and neither the preview nor the Fallow audit takes
      one: read from `#1671`, `#1786`, and `#1821`.
- [x] A pull request that changes the app starts the preview, and one that changes code starts the Fallow audit, as
      before: read from their checks.
- [x] The weekly step ran once on a week made to exceed the line on purpose and opened the issue naming the jobs (run `49614578506`, issue `#1921`, closed after rehearsal).
- [ ] The "after" reading, at least 20 merged pull requests, is at most 10% irrelevant, and its documents-only changes cost at most 5 billed minutes
      each at the median, written in PLAN beside the "before" week.
- [x] `docs/commands.md`, `docs/verify.md` and `docs/standards/engineering.md` say what the report is and what a
      settings change runs.

## Decisions

Answered by Benjamin by dialog on 2026-12-09, in
[the exploration's decisions](../../explorations/check-selection/decisions/):

1. [A new goal owns the gaps and the measure](../../explorations/check-selection/decisions/2026-12-09-a-new-goal-owns-the-gaps-and-the-measure.md).
2. [A change runs only the tasks whose declared inputs it touches](../../explorations/check-selection/decisions/2026-12-09-a-change-runs-only-the-tasks-whose-inputs-it-touches.md); tests are not selected by file.
3. [One plan decides every workflow a pull request starts](../../explorations/check-selection/decisions/2026-12-09-one-plan-decides-every-workflow-a-pull-request-starts.md).
4. [Done is under 10% irrelevant](../../explorations/check-selection/decisions/2026-12-09-done-is-under-ten-percent-of-billed-minutes-irrelevant.md), and 5 billed minutes for a documents change.
5. [The waste report is built first](../../explorations/check-selection/decisions/2026-12-09-the-waste-report-is-built-first.md).
6. [A whole-tree task counts as reached](../../explorations/check-selection/decisions/2026-12-09-a-whole-tree-task-counts-as-reached-and-is-shown-apart.md) and is shown apart.
7. [Local runs are reported, with no line yet](../../explorations/check-selection/decisions/2026-12-09-local-runs-are-reported-with-no-line-yet.md).
8. [A weekly report and an issue keep the line](../../explorations/check-selection/decisions/2026-12-09-a-weekly-report-and-an-issue-keep-the-line.md).
9. [The documents line is judged at the median](../../explorations/check-selection/decisions/2026-12-09-the-documents-line-is-judged-at-the-median.md).
10. [The SPEC matches](../../explorations/check-selection/decisions/2026-12-09-the-check-relevance-spec-matches.md).
11. [A job's minutes are shared equally among the tasks running](../../explorations/check-selection/decisions/2026-12-09-a-jobs-minutes-are-shared-equally-among-the-tasks-running.md).
12. [The planning job is billed and never irrelevant](../../explorations/check-selection/decisions/2026-12-09-the-planning-job-is-billed-and-never-irrelevant.md).
13. [A local run's time is its task time only](../../explorations/check-selection/decisions/2026-12-09-a-local-runs-time-is-its-task-time-only.md).
14. [A whole-tree local run keeps the branch's paths and is judged](../../explorations/check-selection/decisions/2026-12-09-a-whole-tree-local-run-keeps-the-branchs-paths-and-is-judged.md).
15. [ci relevance reads the local half alone with --local](../../explorations/check-selection/decisions/2026-12-09-ci-relevance-reads-the-local-half-alone-with-local.md).
16. [A stopped run notes its turbo run with counts unknown](../../explorations/check-selection/decisions/2026-12-09-a-stopped-run-notes-its-turbo-run-with-counts-unknown.md).
17. [The preview and the two Fallow jobs move into ci.yml](../../explorations/check-selection/decisions/2026-12-09-the-preview-and-the-fallow-jobs-move-into-ci.md).
18. [A documents-only change skips the similar code review with no runner](../../explorations/check-selection/decisions/2026-12-09-a-documents-only-change-skips-the-similar-code-review-with-no-runner.md).
19. [A newer push may cancel a preview deploy in flight](../../explorations/check-selection/decisions/2026-12-09-a-newer-push-may-cancel-a-preview-deploy-in-flight.md).
20. [The "before" reading is three whole days](../../explorations/check-selection/decisions/2026-12-09-the-before-reading-is-three-whole-days.md).
21. [Merge groups and merge-queue pushes select partitions and tasks by the plan](../../explorations/check-selection/decisions/2026-12-15-merge-group-and-queue-pushes-select-by-plan.md).
22. [The weekly relevance report warms its cache nightly before Monday's report](../../explorations/check-selection/decisions/2026-12-15-weekly-relevance-warms-cache-nightly.md).
23. [SPEC Box 7 counts The plan of this run as the one work runner beside the two gate checks](../../explorations/check-selection/decisions/2026-12-15-spec-box-7-counts-one-work-runner.md).
24. [Split tracks for 2026-12-17 and ~2026-12-22](../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md).
25. [Leave rehearse_relevance coupled during the Dec 15–22 measurement week](../../explorations/check-selection/decisions/2026-12-15-leave-rehearse-relevance-coupled-during-measurement-week.md).
26. [Wait for organic single-file PRs through ~2026-12-22](../../explorations/check-selection/decisions/2026-12-15-wait-for-organic-single-file-prs-until-step-6.md).
27. [Defer the local-run line and Relevance.rules.ts cleanup until after step 6](../../explorations/check-selection/decisions/2026-12-15-defer-local-line-and-unmapped-notes-until-step-6.md).
28. [Runs are counted, not days](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md) (2026-12-29): no measured week. The targets stay.
