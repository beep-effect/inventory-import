---
type: Decision
title: "Each job's p95 is at most 300 seconds on each event, forced merge groups included"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "p95 of each job, forced runs too"
  - "No job over 300 s in 20 runs in a row"
  - "The median of each job"
recommended: "p95 of each job, forced runs too"
answer: "p95 of each job, forced runs too"
decides: goals/five-minute-jobs
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-05-a-job-is-cut-past-eight-minutes"
  - "explorations/ci-sharding/decisions/2026-12-09-the-search-of-the-model-stays-whole#the exception to the ceiling"
  - "explorations/ci-sharding/decisions/2026-12-10-the-similar-code-review-is-the-second-indivisible-exception#the exception to the ceiling"
---

# Each job's p95 is at most five minutes

## Question

How is "under 5 minutes" judged? A job's time runs from its runner starting to its end. It counts the setup, about
45 seconds, and leaves out the wait for a runner. One job's time varies by 1.4 to 1.8 times between hosted runners.

## Answer

Benjamin chose "p95 of each job, forced runs too"; the agent recommended the same.

Each job's p95 is at most 300 seconds on each event, over at least 20 runs. Merge groups count, though they
force every task and replay nothing. This replaces the 8-minute ceiling of December 5
and the two exceptions to it. The search of the catalog's model still stays whole. It now answers in 280 seconds
at most in the merge groups read that day.

## Options

- **p95 of each job, forced runs too.** One slow runner does not fail the goal. A typical job lands near 3 to 3.5
  minutes.
- **No job over 300 s in 20 runs in a row.** About 600 jobs with none over. One slow runner restarts the count.
- **The median of each job.** Easier to reach. About half the runs would still hold a job over five minutes.

## Reversing it

A new answered decision with another number or another percentile. The census reads it, so no workflow changes.
