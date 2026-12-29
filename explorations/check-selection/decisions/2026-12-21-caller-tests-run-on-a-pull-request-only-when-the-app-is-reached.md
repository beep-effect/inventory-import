---
type: Decision
title: "The saved-caller tests run on a pull request only when the change reaches the app"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
supersedes:
  - "explorations/versioning/decisions/2026-12-15-required-ci-comparison-against-explicit-supported-baselines#the caller tests on a pull request that does not reach the app"
options:
  - "Only when the app is reached"
  - "On every pull request"
recommended: "Only when the app is reached"
answer: "Only when the app is reached"
superseded_by:
  - "explorations/check-selection/decisions/2026-12-29-the-queue-and-main-do-the-short-check-for-documents#the merge queue runs all 34 tests for a documents-only change"
---

# The saved-caller tests run on a pull request only when the change reaches the app

## Question

[check-relevance](../../../goals/check-relevance/SPEC.md) asks that a pull request changing only `.oxlintrc.json` run
lint and no test. [PR #2235's run](../../../goals/check-relevance/history/2026-12-21-lint-settings-run.md) still ran 34
app tests in its plan job: the comparison of saved Items and MCP `list_items` callers, required on every pull request by
[an earlier decision](../../versioning/decisions/2026-12-15-required-ci-comparison-against-explicit-supported-baselines.md).
When should those tests run on a pull request?

## Answer

I chose to run them only when the change reaches the app; the agent recommended the same.

- The check for changed or deleted saved contracts, and for a missing generator, still runs on every pull request.
- The merge queue still runs all 34 tests before anything lands.
- An unreadable change still runs everything.

## Why

A lint setting or a document cannot change what the app replies, so the tests cost about a minute and can find nothing.

## When it is built

After the measured week closes on 2026-12-24.
[The selection rules stay as they are until then](2026-12-15-leave-rehearse-relevance-coupled-during-measurement-week.md).

## How to reverse

Remove the condition from the two test steps in the plan job.
