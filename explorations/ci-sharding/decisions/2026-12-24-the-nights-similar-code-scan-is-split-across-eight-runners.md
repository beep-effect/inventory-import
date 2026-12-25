---
type: Decision
title: "The night's similar-code scan is split across eight runners"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, the night only"
  - "No, keep it on one runner"
recommended: "Yes, the night only"
answer: "Yes, the night only"
decides: goals/five-minute-jobs#3
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-10-the-similar-code-review-is-the-second-indivisible-exception#not split across runners"
---

# The night's similar-code scan is split across eight runners

## Question

The decision of 2026-12-10 keeps the similar-code review whole: it "is not split across runners". The job was then
allowed to run past the ceiling. The night's scan of the whole repository takes 14 to 23 minutes. May it be split?

## Answer

Benjamin chose "Yes, the night only"; the agent recommended the same.

Eight jobs of about four minutes, estimated, hold every slice of the scan once, so together they compare the pairs one
job did. A red part turns the night red and stops merges. The review on pull requests and merge groups stays one job.

## Options

- **Yes, the night only.** Every nightly job of the scan is under the ceiling.
- **No, keep it on one runner.** The decision of 2026-12-10 stands, and the scan is a named exception to the goal.

## Reversing it

A new answered decision that puts the scan back on one runner and names the exception.
