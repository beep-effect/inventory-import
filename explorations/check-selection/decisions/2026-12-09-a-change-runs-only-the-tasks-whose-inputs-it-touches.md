---
type: Decision
title: "A change runs only the tasks whose declared inputs it touches"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
options:
  - "Tasks by declared inputs"
  - "Also tests by file"
  - "Stay at whole jobs"
recommended: "Tasks by declared inputs"
answer: "Tasks by declared inputs"
---

# A change runs only the tasks whose declared inputs it touches

## Question

Selection stops at whole jobs today. Pull request #1438 changed one lint setting (`.oxlintrc.json`) and ran the
search of the model for 12.5 minutes, the two reviewers for 5.7 and the package tests and builds
([report 05](../research/05-what-twenty-merged-pull-requests-ran.md)). The brief left "selection of tasks inside a
job by the diff" for later, when the targets are met. How fine does selection go, and does it wait?

## Answer

Benjamin chose "Tasks by declared inputs"; the agent recommended the same (dialog, 2026-12-09).

Each kind of task (lint, format, types, test, build, proof) declares the files it reads, and a change runs only the
tasks it reaches, directly or through the workspace graph. A lint setting runs lint. It is built now, in
[check-relevance](../../../goals/check-relevance/SPEC.md), and no longer waits for check-selection's targets. Each
rule that leaves a task out is replayed over merged pull requests before it is enforced, as check-selection holds
every skip.

Tests are not selected by file inside a package.

## Rationale

"Also tests by file" saves the most and is the likeliest to skip a test that would have failed: a test's reach
inside a package is not declared anywhere. "Stay at whole jobs" keeps a settings file running everything any task
could read. Declared inputs are the selector check-selection already chose
([decision](2026-12-05-inputs-and-the-graph-select-and-kinds-are-labels.md)), taken one level down.

## How to reverse it

A new decision that sets a task kind's inputs back to everything; the plan then allocates as it does today.
