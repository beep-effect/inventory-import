---
type: Decision
title: "One plan decides every workflow a pull request starts"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
options:
  - "One plan for all of them"
  - "Preview and Fallow only by path"
  - "Leave them"
recommended: "One plan for all of them"
answer: "One plan for all of them"
---

# One plan decides every workflow a pull request starts

## Question

The preview (`deploy.yml`), the Fallow audit (`fallow.yml`) and the hold check (`hold.yml`) are workflows of their
own. Each takes a runner on every pull request and installs before it asks `bun run beep check profile` whether it
has work: 30 to 51 seconds each on the nine documents-only pull requests of
[report 05](../research/05-what-twenty-merged-pull-requests-ran.md). Does the plan decide them too?

## Answer

Benjamin chose "One plan for all of them"; the agent recommended the same (dialog, 2026-12-09).

The preview and the Fallow audit start only when the plan allocates them, so a documents-only pull request starts
one runner in all. ci-plan's ownership of `ci.yml` extends to `deploy.yml` and `fallow.yml` for this, and
[check-relevance](../../../goals/check-relevance/SPEC.md) builds it after ci-plan's plan job is in `ci.yml`. The
hold check stays as it is where a rule on `main` requires its name.

## Rationale

A paths filter on each workflow is simpler and is a second selector beside the plan, which check-selection's "one
selector" refuses. Leaving them keeps two to three billed minutes on every pull request.

## How to reverse it

A new decision that gives each workflow back its own trigger and its own profile step.
