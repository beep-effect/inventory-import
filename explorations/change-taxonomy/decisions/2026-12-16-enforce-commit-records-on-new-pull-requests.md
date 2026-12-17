---
type: Decision
title: "Enforce commit records on new pull requests"
date: 2026-12-16
state: answered
decides: goals/commit-record#7
chose: benjamin
asked: dialog
options:
  - "Enforce on new PRs only"
  - "Enforce on all PRs immediately"
  - "Keep all PRs report-only for now"
recommended: "Enforce on new PRs only"
answer: "Enforce on new PRs only"
---

# Enforce commit records on new pull requests

## Question

After the [report week](../../../goals/commit-record/history/2026-12-16-report-week.md), which pull requests
should fail CI when a commit fails the check?

## Answer

Benjamin chose enforcement on new pull requests only. Use the pull request's original creation time at the
decision boundary of 2026-12-16 22:52:51 UTC. Earlier pull requests keep reporting on every push and reopen.
For pull requests created from that instant onward, check every non-merge commit the branch adds to main,
including commits authored before the cutoff.

## Rationale

The replay refused 474 of 1,240 commits after the installer fix. Existing branches can finish without rewriting
their history. New pull requests have a clear rule from the start.

## Rejected

Immediate enforcement on existing pull requests would require rewriting some shared branches. Continuing to
report on all pull requests would leave newly opened work without enforcement.

## Reversing it

Record a new decision before changing which pull requests must pass.
