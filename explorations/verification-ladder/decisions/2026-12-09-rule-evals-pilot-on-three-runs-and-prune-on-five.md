---
type: Decision
title: "Rule evals pilot on three runs and prune on five"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Three as a pilot, five or more to prune"
  - "Three throughout"
  - "Ten"
recommended: "Three as a pilot, five or more to prune"
answer: "Three as a pilot, five or more to prune"
decides: goals/agent-loop
---

# Rule evals pilot on three runs and prune on five

I chose; the agent recommended the same.

## Question

The [rule evals](2026-12-08-rule-evals-are-designed-here-and-built-in-agent-loop.md) run the same task with and
without one rule or skill. How many fresh runs of each condition before a rule may be pruned?

## Answer

Three runs a condition as a pilot, read pooled across the tasks and never task by task. No rule or skill is pruned
on fewer than five runs a condition.

## Rationale

The pilot shows whether the eval works at all and what one run costs, which no checked source says. Three
conditions at three runs is about nine agent runs a task.

Three runs cannot carry a prune. A reanalysis of SkillsBench (arXiv:2611.33943, read by a sceptic) found that with
at most three trials a condition, a loss on one task shows only beyond about 24 to 30 points; the figure belongs to
that benchmark's data and is no general rule, but it says which way three runs err. pstack's `no-prose` uses three
throughout. Ten runs, as one lane proposed, is about thirty a task before anyone knows what a run costs.

## How to reverse

A new decision once the pilot has measured the spread between runs: it may raise the number or lower it.
