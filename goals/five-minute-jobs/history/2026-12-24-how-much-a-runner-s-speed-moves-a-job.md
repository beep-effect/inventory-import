---
type: History
title: "How much a runner's speed moves a job"
description: "The spread of job times over 100 forced merge groups, what it leaves for planned work, and one job that took 192 and 291 seconds for the same work."
---

# How much a runner's speed moves a job

Read on 2026-12-24 from the last 100 merge groups whose `ci.yml` passed. A merge group forces every task, so a job does
the same work in each, but for what `main` gained between them. Each job's longest step was divided by that step's median
over the job's runs: 1,388 steps, of the 23 jobs with 20 runs or more and a median step of a minute or more.

| Share of steps | Times the median, at most |
| ---: | ---: |
| 75% | 1.18 |
| 90% | 1.31 |
| 95% | 1.37 |
| 97.5% | 1.44 |
| 99% | 1.58 |

The mutants (1.68) and domain verification (1.53) spread more than the others at their own p95.

A job of 170 seconds of work at the median, with 60 of setup, has a p95 near 293 seconds. The packing ceiling of 170
holds, with nothing to spare: a weight that is 5% too low puts its job over.

## One job, twice

The root laws and the schemas share a runner. They took 149 seconds of work in run 51662825433 and 248 in run
51666306781, for the same 48 tasks: 525 and 902 seconds of processor time. The linter read the same 7,493 files in 3.0
and 5.6 seconds. The machine was slower, not the laws. The job ended at 291 seconds. Its weight of 149 came from the
faster run, so it is read again before the second pull request keeps it.
