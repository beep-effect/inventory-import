---
type: Decision
title: "The preview and the two Fallow jobs move into ci.yml"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#4
options:
  - "Move them into ci.yml"
  - "Reusable workflows"
  - "Keep separate workflows"
recommended: "Move them into ci.yml"
answer: "Move them into ci.yml"
governs:
  - packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts
---

# The preview and the two Fallow jobs move into ci.yml

## Question

[One plan decides every workflow a pull request starts](2026-12-09-one-plan-decides-every-workflow-a-pull-request-starts.md),
and the preview (`deploy.yml`), the Fallow audit and the Fallow similar code review (`fallow.yml`) start only when
the plan allocates them. A workflow file starts a runner for every job it decides on, so a job of `deploy.yml` or
`fallow.yml` cannot read the plan of `ci.yml` without a runner of its own. How does the plan start them?

## Answer

Benjamin chose "Move them into ci.yml"; the agent recommended the same (dialog, 2026-12-09).

"Preview", "Fallow audit" and "Fallow similar code review" become jobs of `ci.yml` that wait on the plan job and start
only when its `started` output lists them. Their job and check names stay exactly as they are, so ruleset 28105025
and `requiredChecks` in `packages/infra/src/GitHub.stack.ts` are unchanged. Every guard of the preview moves with it
unchanged: the plan and its database check, the environment, the permissions, the concurrency group, and the pins of
`DeployWorkflow.test.ts`. `deploy.yml` keeps the preview's removal on close, staging and production; `fallow.yml`
keeps the health badge and the nightly jobs.

## Rationale

It is the one way the jobs take no runner when the plan leaves them out and keep their names, and so the required
check's.

## Rejected

- "Reusable workflows": each job stays in its file and `ci.yml` calls it, but every check is renamed
  "<caller> / <job>", and the required "Fallow similar code review" would need the ruleset and the stack changed
  with it.
- "Keep separate workflows": each derives the plan in a first step of its own; one selector, but every pull request
  still pays a runner for each, and the SPEC's "start only when the plan allocates them" is not met.

## How to reverse it

A new decision; the jobs move back to their files with their own `pull_request` (and, for the review, `merge_group`)
triggers, the plan's `started` output unread.
