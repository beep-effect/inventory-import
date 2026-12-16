---
type: Decision
title: "The modeling ports bring every test of every ported module"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "All their tests"
  - "Laws and properties only"
recommended: "All their tests"
answer: "All their tests"
decides: goals/modeling-ports
---

# The modeling ports bring every test of every ported module

## Question

The fourteen packages have about 95,000 lines of tests upstream. Do they come along in the porting pull request?

## Answer

"All their tests". Every test of every ported module comes over, its imports of beep-effect's test helpers
(`@beep/test-runner`, `@beep/test-utils`, `@beep/fc-runs`, `@beep/memfs`, `@beep/hidden`, `@beep/github`) rewritten
to this repository's runner and helpers, so hosted CI proves each port behaves as it does upstream.

- Rejected: "Laws and properties only", smaller and faster, with less proof.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: delete the example tests and keep the property and round-trip ones.
