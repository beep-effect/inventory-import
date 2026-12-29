---
type: Decision
title: "The two summary jobs are left out on main"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-24-required-summaries#the summaries' runners on a push to main"
options:
  - "Yes, leave them out on main"
  - "Keep them everywhere"
recommended: "Yes, leave them out on main"
answer: "Yes, leave them out on main"
---

# The two summary jobs are left out on main

## Question

Two small jobs, "Check, test and build" and "Proofs and search of the model", only add up the results of the others so that a pull
request may merge. They also run after each merge, on main, where nothing waits for them, at about 2 billed minutes a merge. May they be
left out there?

## Answer

I chose "Yes, leave them out on main"; the agent recommended the same.

- A push to `main` starts neither job. Every other event starts both, as before: a pull request, a merge group, a night, a run asked for
  by hand, and a push to a release branch.
- On a pull request and in a merge group each still keeps its runner and must report success, as I answered on 2026-12-24.
- A red job of a push to `main` is red by itself, and the merge gate and the orchestrator's sweep read it by its own name.

## How to reverse it

Take the condition on the push to `main` out of the two jobs' `if:` in `.github/workflows/fleet-ci.yml`, and count their answers on a push
again (`answeredEvents` in `Census.rules.ts`).
