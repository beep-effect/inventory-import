---
type: Decision
title: "The first job writes a plan; only the jobs it names start, and the gates read the plan"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The first job writes a plan; only planned jobs start"
  - "Every job still starts and asks for itself"
recommended: "The first job writes a plan; only planned jobs start"
answer: "The first job writes a plan; only planned jobs start"
---

# The first job writes a plan and only planned jobs start

## Question

With [a first job that classifies](2026-12-05-a-run-starts-with-one-cheap-job.md), how do the heavy jobs learn what
to run? Today each of thirteen jobs takes a runner, checks out, installs and then asks; a skipped job bills about a
minute, eleven of them on a documents run
([research 02](../research/02-what-this-repository-runs-today.md), gap 13).

## Answer

Benjamin chose "The first job writes a plan; only planned jobs start"; the agent recommended the same (dialog,
2026-12-05).

- The first job prints one plan: the jobs and the tasks this change needs, each left-out job with its reason.
- Only the planned jobs take runners.
- The two required gates read the plan and pass only when every planned job succeeded. A gate still never accepts a
  skip on trust: it accepts a job's absence only because the plan, made by a job that succeeded, says so.
- A pull request's computed marks (lane, skipped, with reasons) are that plan
  ([labels are computed marks](../../change-taxonomy/decisions/2026-12-04-labels-are-computed-marks.md)).

## Options

- **The first job writes a plan; only planned jobs start.**
- **Every job still starts and asks for itself.** No change to the gates; the billed minute and the wait for a
  runner stay on each skipped job.

Recommended: the first.

## What a goal must settle before it builds this

The plan's schema, and how a gate tells "not planned" from "planned and never reported".

## Reversing it

A new answered decision that supersedes this one; the plan stays useful as the pull request's marks.
