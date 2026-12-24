---
type: Reference
title: "What the review of the first pull request found"
description: "Two findings CodeRabbit made on #2364 as it landed, and how each was repaired."
---

# What the review of the first pull request found

#2364 landed on 2026-12-24 as `e1b2153895`, its merge group green (run 51675509656). CodeRabbit's review of it arrived
while the merge group ran. Both findings hold and are repaired in one pull request after it.

- **A release branch could no longer pass CI.** Releases 0.8 and 0.9 run their own CLI, which has no `ci work`, with the
  steps of main's `fleet-ci.yml`, which call it. Benjamin chose that a
  [release branch runs its own CI steps](../../../explorations/ci-sharding/decisions/2026-12-24-a-release-branch-runs-its-own-ci-steps.md).
- **The census passed a job it had hardly measured.** It asked for 20 answered runs of an event and then judged any job
  with one time. A job an event started now needs 20 measured runs, or there is no verdict. A job the event only skipped
  is listed and not judged. In 64 pull request runs read that day the plan had packed jobs under joined names, so a
  job's runs are counted over every runner that held it.
