---
type: Decision
title: "A device code lives thirty minutes"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "30 minutes, 5 seconds"
  - "10 minutes, 5 seconds"
  - "15 minutes, 10 seconds"
recommended: "30 minutes, 5 seconds"
answer: "30 minutes, 5 seconds"
decides: goals/better-auth-plugins#16
---

# A device code lives thirty minutes

**Question.** How long does a device code live, and how often may a device poll for its token?

**Answer.** I chose 30 minutes, 5 seconds. The agent recommended the same.

**Rationale.** A device code lives 30 minutes and a device polls at most every 5 seconds. These are Better Auth's own defaults; a device that polls faster is told to slow down.

**Reversal.** A later decision can shorten the code's life or slow the polling.
