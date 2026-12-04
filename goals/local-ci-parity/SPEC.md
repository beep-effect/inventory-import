---
type: Goal
title: Local checks before pull request publication
description: Run the locally reproducible PR checks on the exact prospective merge and record what needs hosted verification.
status: done
from: explorations/ideal-architecture
---

# Local checks before pull request publication

## Objective

Catch integration failures before publication. Check what Git is about to push against a freshly fetched main and print the head, base and prospective tree that were checked.

## Non-goals

Provider deployments from a workstation, replacement of the merge-time gate, and changes to the hosted workflow schedule.

## Constraints

Use pinned Lefthook for pre-push and keep Bun prepare and the native documentation hooks. Keep the workstation checks. Use the PR workflow selections and fail closed when their definitions change. Publish an exception only as an explicit draft with matching diagnostics on untouched main and a link to the shared repair.

## Acceptance

- [x] Real Git pushes exercised the pinned hook from fresh and linked checkouts, including a push whose source was different from HEAD and a push that supplied a raw SHA.
- [x] The taxonomy regression passed on the two inputs independently and failed on the prospective tree. Git refused the destination update.
- [x] Local controls exercised a matching draft diagnostic, rejection of a different diagnostic, workflow drift, concurrent linked worktrees and the standalone hosted-only classifications.
- [x] The publication guide and the approved trait explain what to cite when a push fails or Actions observes a result the workstation cannot verify.

See the [plan](PLAN.md) for the implementation evidence. The PR records the receipt for its own head and base and the corresponding Actions results.

## Decisions

[The six publication decisions](../../explorations/ideal-architecture/decisions/2026-12-03-local-checks-before-pr-publication.md) set the scope. [The evidence trait decision](../../explorations/traits/decisions/2026-12-03-ci-claims-match-evidence.md) records approval.
