---
type: Decision
title: "Rule evals are designed here and built in agent-loop"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Designed in the ladder, built in agent-loop"
  - "A fourth trial now"
  - "Not now"
recommended: "Designed in the ladder, built in agent-loop"
answer: "Designed in the ladder, built in agent-loop"
decides: goals/agent-loop
---

# Rule evals are designed here and built in agent-loop

I chose; the agent recommended the same.

## Question

The last rung of Lauren Tan's list: a rule or a skill must be measured, to show that it improves an outcome. The
pstack skill `no-prose` does it as a blinded ablation: the full instructions, the domain instructions alone and a
minimal root file, three fresh runs each on a real task, graded blind by another vendor's model. That is about nine
agent runs a task. Where and when does this repository get it?

## Answer

This packet writes the design: the tasks, the rubric and the prune rule, set before any run. It is built as steps
of the goal [agent-loop](../../../goals/agent-loop/SPEC.md), which already keeps the record of sessions and the
replay candidates. No new goal is opened and no run is made this week.

## Rationale

A fourth trial now would give the earliest evidence of which prose is dead weight, at about nine headless runs
against the weekly cap while `main` is being repaired. Leaving the rung as it is keeps traits judging code and
nothing measuring the rules.

## How to reverse

A new decision that runs the ablation as a trial of this packet, or that gives it a goal of its own.
