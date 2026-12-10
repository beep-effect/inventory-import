---
type: Decision
title: "A work item is a goal's numbered step"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Goal steps only"
  - "Goal steps and PRs"
  - "Goals, steps and PRs"
recommended: "Goal steps only"
answer: "Goal steps only"
---

# A work item is a goal's numbered step

I chose; the agent recommended the same.

## Question

What is a work item in the pilot? Is "`goals/x#3` is blocked" the only kind of claim, with pull request 1509 cited as evidence, or may an agent also claim that the pull request itself is blocked?

## Answer

A goal's numbered step, and nothing else: every claim names `goals/<slug>#<step>`, as the rows of a `PLAN.md` are numbered. Pull requests, checks and decisions are evidence. The pulse counts steps, each once. T-17 stays a fixture.

## Rationale

Two or three kinds of work item let a claim about a pull request and a claim about its step disagree, and every screen would then label the kind and reconcile them. One kind keeps the count honest ([report 07](../research/07-the-lanes-merged-and-checked.md), section 4.5).

## How to reverse

A new decision that adds a kind to the work item reference; publications already made keep their step.
