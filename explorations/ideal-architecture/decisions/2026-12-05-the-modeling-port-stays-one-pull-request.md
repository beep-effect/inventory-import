---
type: Decision
title: "The modeling port stays one pull request, each package green before the next"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "One PR, several sessions"
  - "Smaller PRs"
  - "Sources first, then tests"
recommended: "One PR, several sessions"
answer: "One PR, several sessions"
decides: goals/modeling-ports#8
---

# The modeling port stays one pull request, each package green before the next

## Question

The laws turn each port into a rewrite of upstream's tests and parsers: after three of the fourteen packages, about
40 `dual` fixes and 45 `fn-return` and test-body fixes remained, and the 222 upstream test files share that style.
Does the port stay in one pull request, split into several, or land sources before tests?

## Answer

"One PR, several sessions". The port stays the goal's second pull request. Each lane makes one package pass every
law before it starts the next, the branch is pushed after each package, and the pull request opens only when every
law passes. The work takes as many lane sessions as it needs.

- Rejected: "Smaller PRs", which breaks the two pull requests Benjamin asked for; "Sources first, then tests",
  which leaves packages on the branch that do not pass their laws.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: split the branch by the step order of the plan and open one pull request a step.
