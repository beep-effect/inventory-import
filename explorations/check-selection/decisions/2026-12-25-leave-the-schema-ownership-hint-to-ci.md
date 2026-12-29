---
type: Decision
title: "Leave the schema ownership hint to CI"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave it to CI"
  - "Keep it and measure"
  - "Build the faster check first"
recommended: "Leave it to CI"
answer: "Leave it to CI"
decides: goals/back-pressure#2
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#the hint can come back only after January 8"
---

# Leave the schema ownership hint to CI

The question was whether the check that runs after every edit should stop giving its schema hint before the two measured
weeks start. Benjamin chose to leave it to CI, as recommended.

He was told that the hint never blocks an edit, and that CI refuses the same mistake later. Agents learn of it in minutes
where they learned of it in seconds. The hint can come back after January 8 with the faster edit check.

The hint built a TypeScript program for the edited file. In [four hours of the newest version](../../../goals/back-pressure/history/2026-12-25-the-schema-hint-left-to-ci.md)
all 30 calls over the [1 GiB limit](2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md) had built one.
