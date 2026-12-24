---
type: Decision
title: "A job whose work passes 8 minutes at p95 is cut into shards, by the census"
date: 2026-12-05
state: superseded
chose: benjamin
asked: dialog
options:
  - "8 min of work at p95"
  - "10 min of work at p95"
  - "6 min of work at p95"
recommended: "8 min of work at p95"
answer: "8 min of work at p95"
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-24-each-jobs-p95-is-at-most-five-minutes"
---

# A job is cut past eight minutes

## Question

When is a job cut into shards? At a 15-minute target with a nine-to-ten-minute quiet run nothing has to be cut today:
the two longest jobs (the root laws, up to 600 s, and the CLI with the catalog's domain, up to 582 s) leave about
five minutes for the queue.

## Answer

Benjamin chose "8 min of work at p95"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **8 min of work at p95.** A job past it is cut, by what the census measured. Today that is the two longest: two
  more jobs a run, paid for by the jobs the plan and the forced-run change free, and a quiet run of about seven
  minutes.
- **10 min of work at p95.** A rule only; nothing is cut now and a quiet run stays nine to ten minutes.
- **6 min of work at p95.** Six jobs cut now, about six more jobs a run; the capacity freed elsewhere is mostly spent
  again.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one. The ceiling is one number the partition table's check reads.
