---
type: Decision
title: "A run starts with one cheap job; the heavy jobs take runners only after it passes"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Two stages: one cheap job first"
  - "Drafts run the cheap stage only"
  - "Wait for quiet before starting"
  - "Leave the start; fix elsewhere"
recommended: "Two stages: one cheap job first"
answer: "Two stages: one cheap job first"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-11-29-change-classification-round-four-where-the-profile-is-asked#each job asks for itself, after its install"
---

# A run starts with one cheap job

## Question

On 2026-12-05, 625 of 994 pull-request runs were cancelled by a newer push after taking thirteen runners and about
38 job-minutes each. The pool was nearly full, so a job waited a median 13.4 minutes for a runner
([research 02](../research/02-what-this-repository-runs-today.md), "What a day cost"). How should a run start?

## Answer

Benjamin chose "Two stages: one cheap job first"; the agent recommended the same (dialog, 2026-12-05).

One runner classifies the change and runs the laws scoped to it. The heavy jobs take runners only after that job
passes. A superseded push, or one a law refuses, costs one runner.

"Each job asks for itself, after its install", from change classification round four, is superseded in that part.
What round four also says stands: the required gates never accept `skipped`, an unreadable diff runs everything and
a crash is red.

## Options

- **Two stages: one cheap job first.** Adds the first stage's minutes to a green run when the pool is idle.
- **Drafts run the cheap stage only.** Cheapest; an agent with no local checks learns of a test failure only after
  the pull request is marked ready.
- **Wait for quiet before starting.** Adds the wait to every run, the last included.
- **Leave the start; fix elsewhere.** Thirteen jobs start on every push.

Recommended: the first. It is the only option that cuts the cost of a thrown-away run without hiding a failure
from the author.

## What a goal must settle before it builds this

How long the first job may take, which laws it holds, and how the two required gates read a run whose second stage
never started.

## Reversing it

A new answered decision that supersedes this one puts the jobs back at the start; nothing stored changes.
