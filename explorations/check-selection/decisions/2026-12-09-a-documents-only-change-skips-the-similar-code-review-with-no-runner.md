---
type: Decision
title: "A documents-only change skips the similar code review with no runner"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#4
options:
  - "Skip with no runner"
  - "Skip with a short runner"
  - "Always run it"
recommended: "Skip with no runner"
answer: "Skip with no runner"
governs:
  - packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts
---

# A documents-only change skips the similar code review with no runner

## Question

"Fallow similar code review" is a required check on `main` (ruleset 28105025, and `requiredChecks` in
`packages/infra/src/GitHub.stack.ts`). On a documents-only pull request it took a runner and a billed minute to
install and skip its work by its own profile (30 s on #1487). Once it is a job of `ci.yml` started by the plan, may
the plan leave it out of a documents-only change?

## Answer

Benjamin chose "Skip with no runner"; the agent recommended the same (dialog, 2026-12-09).

The job is skipped by its condition on the plan's `started` output: no runner, no billed minute. GitHub counts a job
skipped by its condition as passing a required check, and the plan job's log says why it was left out. Documents only
is decided by the plan from the changed paths, never a label or the author; nothing under `packages/`, `apps/` or
`.fallow/`, no `.ts`, `.tsx` or `.js` file, `.fallowrc.jsonc` and no workflow is ever a document; a merge group
decides on the group's whole change, read from the main it was built on (`merge_group.base_sha`), so a documents
pull request queued behind a code one does not skip the code: a group that holds any code runs the review in full,
and a group whose whole change is documents only skips it as a pull request does, as the job's own profile step did
before. That reading is for this one row of the plan; every other row of a merge group runs whatever the change until
check-selection's merge-group selection (its step 1). A plan job that failed or was cancelled on its own starts the
review all the same, so a review a broken plan left out cannot pass unrun.

## Rationale

The check stays required and runs on every change that has code, and a documents change pays nothing for it. That the
queue takes the skipped check is proven on a real documents-only pull request and its merge group after the push.

## Rejected

- "Skip with a short runner": the job always starts and only says why it skipped; a runner and a billed minute on
  every documents change. It is the fallback if the queue strands a skipped check: the job's `if` loses its
  allocation, which its steps already read as `REVIEW`.
- "Always run it": the review's model and search on a change with no function; a runner of unmeasured length.

## How to reverse it

A new decision; the fallback above is the change, or the table's reach for `similar-code-review` becomes `Every`.
