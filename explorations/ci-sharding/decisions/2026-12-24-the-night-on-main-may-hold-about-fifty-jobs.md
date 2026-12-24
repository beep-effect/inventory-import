---
type: Decision
title: "The scheduled night on main may hold about fifty jobs"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow about 50 at night"
  - "Move it to Fallow's night"
  - "Scan only what changed"
recommended: "Allow about 50 at night"
answer: "Allow about 50 at night"
decides: goals/five-minute-jobs#3
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-24-cheaper-work-first-then-split-on-free-runners#the limit of about 40 jobs, for the scheduled run on main"
---

# The scheduled night on main may hold about fifty jobs

## Question

The scan of the whole repository for similar code takes about 20 minutes in one job of `ci.yml`'s night. Split into
eight it fits, and that night then holds about 49 jobs, past the limit of about 40 a run. What gives? [The groundwork](../../../goals/five-minute-jobs/history/2026-12-24-where-the-nights-time-goes.md) holds the measurements.

## Answer

Benjamin chose "Allow about 50 at night"; the agent recommended the same.

The limit of about 40 jobs a run stays for pull requests, merge groups and pushes. The scheduled run on main may hold
about 50. The eight parts of the scan are jobs of the night alone and start a few at a time. The required check keeps
its name on the short scan, and a red part keeps the night red.

## Options

- **Allow about 50 at night.** Only the scheduled run passes 40. Nothing is lost, and a failure still stops merges.
- **Move it to Fallow's night.** CI's night stays at about 40. A pair the scan finds would no longer stop merges.
- **Scan only what changed.** One or two jobs that repeat what merges already scan, so the pairs those miss stay hidden.

## Reversing it

A new answered decision that holds the night to the same limit.
