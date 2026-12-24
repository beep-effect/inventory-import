---
type: Decision
title: "Every CI job counts toward the five minutes: what a change waits for first, then the nights"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "What a change waits for, then the nights"
  - "Only what a change waits for"
  - "Everything at once"
recommended: "What a change waits for, then the nights"
answer: "What a change waits for, then the nights"
decides: goals/five-minute-jobs
---

# Every job counts and the nights come second

## Question

Benjamin set the goal "every CI job completes in under 5 minutes" on December 24. Which jobs does it cover?

In the runs since 13:24 UTC that day, 9 to 17 of the 31 jobs of a code run passed 300 seconds. The longest, the
documentation site, took 498 seconds at the median in a merge group. The nightly jobs are far longer. Each
catalog mutant shard takes 20 to 36 minutes, the Fallow mutation sample 44, the similar-code review 15 to 23
and the weekly relevance report 25.

## Answer

Benjamin chose "What a change waits for, then the nights"; the agent recommended the same.

The first stage is `ci.yml` on pull requests, merge groups and pushes, with the pull request hold, the Fallow
push and the reference point. The second stage is the nightly and weekly jobs.

## Options

- **What a change waits for, then the nights.** Every job counts, in the order in which someone waits for it.
- **Only what a change waits for.** The nightly and weekly jobs would keep their length and be named as out of scope.
- **Everything at once.** One finish line, with the release preparation and the authentication trial in it too.

## Reversing it

A new answered decision that drops the second stage.
