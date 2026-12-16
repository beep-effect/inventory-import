---
type: Decision
title: "The two hanging HAR tests are skipped with a reason"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Skip them with a reason"
  - "Keep main red until fixed"
  - "Ask me again then"
recommended: "Skip them with a reason"
answer: "Skip them with a reason"
---

# The two hanging HAR tests are skipped with a reason

## Question

`packages/tooling/tool/app-map/test/Har.slow.test.ts` (post-sign-in) and `RecordedWrite.slow.test.ts` hang on the
hosted runner, as they already did on `main`: they run to the test and hook timeouts while every other slow file
ends in seconds. The cause is not yet known. If no fix lands today, should the pull request that repairs `main` skip
them, keep `main` red until they are fixed, or ask again then?

## Answer

Skip only those two, each with a reason that names the hang, so the repair can land. The app-map pull request that
finds the cause turns them back on.
