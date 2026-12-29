---
type: Decision
title: "Drop the always-running process for edit checks"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
options:
  - "Drop it, keep the first part"
  - "Build it with limits"
recommended: "Drop it, keep the first part"
answer: "Drop it, keep the first part"
decides: goals/back-pressure#8
---

# Drop the always-running process for edit checks

## Question

Should the always-running process for edit checks still be built?

It was the second part of [step 8](../PLAN.md#step-8-a-faster-edit-check): one process a checkout that stays loaded and
answers every edit check. The first part lists the repository's files once per call.

## Answer

I chose "Drop it, keep the first part"; the agent recommended the same.

The schema ownership hint stays in CI, where a miss is found some minutes later. My decision to
[leave it there](../../../explorations/check-selection/decisions/2026-12-25-leave-the-schema-ownership-hint-to-ci.md)
stays in force.

## Rationale

With the first part in place, the process would save about 0.1 to 0.15 s an edit. That is an estimate, because the
process was not built. Each one would hold 105 to 120 MiB while idle and about 190 MiB while working. For 36 checkouts
that is roughly 4 GiB held idle. The [measurements](../history/2026-12-29-step-8-measurements.md) say how each number was
taken and what was not timed.

This replaces no recorded decision. The only trace of my earlier wish for the process was a sentence in the plan: an
audit of slow tool calls reported that I chose to have the step done.

## Reversing it

A new answered decision that asks for the process, with a memory limit for all checkouts together.
