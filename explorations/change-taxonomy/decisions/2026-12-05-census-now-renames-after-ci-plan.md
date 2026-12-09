---
type: Decision
title: "The change-class census runs now; CI job names wait for ci-plan's job list"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Census now, renames after ci-plan"
  - "The full round now"
  - "Keep it parked"
recommended: "Census now, renames after ci-plan"
answer: "Census now, renames after ci-plan"
---

# The change-class census runs now; CI job names wait for ci-plan's job list

## Question

The packet had two questions left: the list of `Change-Class` values, and CI job names. The goal `ci-plan` is
changing the job list, and its step 3 settles it. Which runs now?

## Answer

Benjamin chose "Census now, renames after ci-plan"; it was the recommendation (dialog, 2026-12-05, relayed by the
portfolio orchestrator).

- **Now:** a census of the change classes over git history, as an `effect/cli` command, with a report proposing the
  `Change-Class` values and the check lanes each maps to. The open questions about the values go to Benjamin.
- **Held:** the CI job-naming proposal waits until ci-plan step 3 has settled the job list. No required job is
  renamed.

## Options

- **Census now, renames after ci-plan.** The census reads only git; the names wait for the list they would name.
- **The full round now.** Names proposed for jobs that ci-plan may merge, split or remove.
- **Keep it parked.** Nothing until ci-plan is done.

## Reversing it

A new answered decision that supersedes this one.
