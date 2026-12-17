---
type: Decision
title: "The probe recheck runs hourly"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces
options:
  - "Hourly"
  - "Every ten minutes"
  - "Daily"
recommended: "Hourly"
answer: "Hourly"
governs:
  - packages/knowledge/host/src/ProbeRecheck.cron.ts
---

# The probe recheck runs hourly

## Question

[The architecture](../design/01-architecture.md#open-for-benjamin) left open how often `ProbeRecheck.cron.ts`
re-asks the probes of current versions. The recheck only raises `Recheck` challenges; it never changes an answer.

## Answer

Hourly. I chose; the agent recommended the same. A merged pull request is noticed within the hour, and the GitHub
reads stay small on an API quota that every gate shares.

- **Rejected: Every ten minutes.** Six times the GitHub reads for faster notice.
- **Rejected: Daily.** A stale Blocked could stand for up to a day after its pull request merges.

## How to reverse

Record a new decision with another interval; the cron's schedule is one line in the model host.
