---
type: Decision
title: The rebuild machine runs the outcome sweep
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Rebuild machine
  - GitHub Actions
  - Defer agent-outcomes
recommended: Rebuild machine
answer: Rebuild machine
---

I chose the rebuild machine to run the scheduled [agent-outcomes sweep](../../../goals/agent-outcomes/PLAN.md). The agent recommended the same.

The command uses the machine's checkout of each enrolled repository to walk first-parent main and collect merges, pull requests and check runs. After downtime it resumes from the last recorded merge. Running it again over the same commits adds no records.

I considered a hosted GitHub Actions schedule and deferring the choice until the rebuild step merges. Running beside the rebuild gives the sweep a local checkout and lets it catch up after a missed run.

A future decision can move the scheduler while preserving the recorded checkpoint.
