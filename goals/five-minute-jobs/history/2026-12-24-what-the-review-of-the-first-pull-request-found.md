---
type: History
title: "What the review of the first pull request found"
description: "Two findings CodeRabbit made on #2364 as it landed, a third its merge group could not show, and how each was repaired."
---

# What the review of the first pull request found

#2364 landed on 2026-12-24 as `e1b2153895`, its merge group green (run 51675509656). CodeRabbit's review of it arrived
while the merge group ran. Both findings hold. A third defect showed on the first two pull requests to run
on it. All are repaired in one pull request after it.

- **A release branch could no longer pass CI.** Releases 0.8 and 0.9 run their own CLI, which has no `ci work`, with the
  steps of main's `fleet-ci.yml`, which call it. Benjamin chose that a
  [release branch runs its own CI steps](../../../explorations/ci-sharding/decisions/2026-12-24-a-release-branch-runs-its-own-ci-steps.md).
- **The census passed a job it had hardly measured.** It asked for 20 answered runs of an event and then judged any job
  with one time. A job an event started now needs 20 measured runs, or there is no verdict. A job the event only skipped
  is listed and not judged. In 64 pull request runs read that day the plan had packed jobs under joined names, so a
  job's runs are counted over every runner that held it.
- **The CLI's start-up test failed its budget on a runner that was only busy.** #2364 gave the second set of the CLI's
  tests three test workers in place of one. Beside two others, `laws --help` used 929 and 1,006 ms of processor time at
  its fastest, over its 840 ms, in runs 51678288531 and 51677837045. The same test files took 2.7 times as long each as
  with one worker, and the start costs the same on both branches as on main. The budget is unchanged. The test now runs
  once every other file of its task has ended.

## What its merge group did not test

A merge group runs main's copy of `fleet-ci.yml`, so #2364's own group ran on the workflow it replaced. Its rows came
from the new table and its settings from the old steps: one test worker, two tasks at a time and the similar code review
in one pass. Eleven of its jobs took over 300 seconds (410 the longest, the similar code review 310). Those times say
nothing about the new layout. The first reading that does is of a pull request or merge group begun after
`e1b2153895`.
