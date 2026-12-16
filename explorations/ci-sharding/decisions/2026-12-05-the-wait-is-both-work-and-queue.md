---
type: Decision
title: "The packet solves both waits: a quiet run's minutes and a burst's queue, queue time counted"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Both, queue time counted"
  - "Burst wait only"
  - "Quiet run only"
recommended: "Both, queue time counted"
answer: "Both, queue time counted"
---

# The packet solves both waits

## Question

CI runs of 2026-12-05 show two waits ([research 01](../research/01-where-the-time-goes.md)). A quiet run answers in
nine to ten minutes, set by its two longest jobs. A run in a burst took 86 to 91 minutes with at most ten of work,
the rest queued for one of the organization's 60 hosted runners. A shard shortens the first and lengthens the second.
Which is this packet solving?

## Answer

Benjamin chose "Both, queue time counted"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Both, queue time counted.** One target on the time from a push to the required check's answer, as beep-effect's
  charter counts it. A shard is allowed only where it does not push runs into the 60-job limit, and the packet must
  also cut jobs or add runners.
- **Burst wait only.** The quiet run is left alone; the packet is about runner capacity and jobs per merged pull
  request.
- **Quiet run only.** The longest jobs are sharded to about five to seven minutes, and bursts get worse: a run of 20
  jobs reaches the 60 with three runs at once.

Recommended: the first. On the afternoon measured the queue was nine times the work, so a packet that counted only
work would make the larger wait longer.

## Reversing it

A new answered decision that supersedes this one, before a goal builds on it.
