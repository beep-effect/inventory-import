---
type: Decision
title: "Apply the PR complexity limits to new test functions"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Gate new tests"
  - "Warn on new tests"
recommended: "Gate new tests"
answer: "Gate new tests"
decides: "goals/fallow-burndown#8"
---

# Apply the PR complexity limits to new test functions

Benjamin chose the same inclusive maxima for new test functions as for production functions. A newly introduced test callback at 8 cyclomatic or 11 cognitive blocks its pull request. A function at 7 cyclomatic and 10 cognitive passes both limits. Inherited findings stay in the burndown. Fallow 3.53 records a test-file exemption, so the PR gate reads its native attribution and measured complexity values to enforce this decision.
