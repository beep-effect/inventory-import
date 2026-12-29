---
type: Decision
title: "The \"before\" reading is three whole days"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#0
options:
  - "Three whole days"
  - "Whole week, all of it"
  - "Whole week by job only"
  - "9 December only"
recommended: "Three whole days"
answer: "Three whole days"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#the after reading on the same weekdays a week or more later"
---

# The "before" reading is three whole days

## Question

The goal's first step ends with a "before" week read by `bun run beep ci relevance`. The week of 2 to 9 December
2026 holds about 715 merged pull requests, not the 100 to 300 the plan assumed (56, 299, 102, 235 and 23 on 2 to 6
December, none on 7 and 8 December, 94 on 9 December). The report costs about 30 calls of GitHub's core quota for
each merged pull request, so the whole week is about 21,000 calls, some 15 hours at 1,500 calls an hour from the
5,000 an hour every agent of the account shares. Which baseline is read?

## Answer

Benjamin chose "Three whole days"; the agent recommended the same (dialog, 2026-12-09).

The baseline is 2, 6 and 9 December 2026, each read in full, jobs and tasks both: about 173 merged pull requests
and about 5,200 calls over four to five hours. The "after" reading is three whole days too, the same weekdays a
week or more later, and the two are compared day for day and in sum.

## Rationale

The three days are a quiet day, a weekend day and the day after the two-day freeze, so the sum is not one kind of
day. The whole week costs four times as much quota for a number whose causes the three days already rank, and it
would take the quota from the other agents for most of a day.

## Rejected

- "Whole week, all of it": exactly what the spec's words say, at about 21,000 calls.
- "Whole week by job only": a change to the report first, and a week with no task-level cause.
- "9 December only": one day after a freeze is not typical.

## How to reverse it

A new decision, and a longer read: the report keeps every run it read in its cache, so more days of the same week
cost only what they add.
