---
type: Decision
title: "When every account is spent, the thread waits for the earliest reset and resumes"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Wait for the earliest reset, then resume"
  - "Fall on to Grok and the other pools"
  - "Stop and notify only"
recommended: "Wait for the earliest reset, then resume"
answer: "Wait for the earliest reset, then resume"
---

Question: when every account in a thread's list is spent, what does the thread do?

Answer: I chose to wait for the earliest reset, then resume. The agent recommended the same.

The thread is armed to resume on whichever account resets first, and T3 Code tells me once that the pool is spent
and when the thread resumes.

Rationale: nothing is lost and nothing needs me. Falling on to SuperGrok, Junie or Kimi keeps work moving at lower
quality, on pools outside the list I described. Stopping with a notification leaves the work waiting on me.

Reverse: turn the wait off in the pool setting; the thread then stays failed.
