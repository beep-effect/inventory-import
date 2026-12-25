---
type: Decision
title: "A merge group that runs every check may start 41 jobs"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "41 at most"
  - "40, with a law runner given back"
  - "40, with the reasoner moved"
recommended: "41 at most"
answer: "41 at most"
decides: goals/five-minute-jobs#2
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-24-cheaper-work-first-then-split-on-free-runners#the limit of about 40 jobs, for merge groups"
---

# A merge group that runs every check may start 41 jobs

## Question

I chose "about 40 at most", and the goal's specification wrote that down as "40 or fewer". `main` started 41 when I was
asked, and so did #2401, which splits the law checks differently because two of those jobs had reached 292 and 276
seconds. How many may a merge group start when it runs every check?

## Answer

I chose "41 at most"; the agent recommended the same.

The two slow law jobs stay split. The goal's specification says 41.

## Options

- **41 at most.** It costs no more runners than `main` uses. The free limit is 60 at once, shared with beep-effect.
- **40, with a law runner given back.** The two jobs would be near 292 and 276 seconds again, so one slow runner could
  pass five minutes.
- **40, with the reasoner moved.** The vocabulary's reasoner, about 75 seconds, would join the model's checks. It takes
  two more pull requests, and extra work so that a failing reasoner still does not block a merge.

## Reversing it

A new answered decision with another number. The partition table and its weights follow it.
