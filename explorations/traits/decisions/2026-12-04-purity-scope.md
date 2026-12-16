---
type: Decision
title: Which empty-seeded accumulators the migration covers
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - Traversal results
  - Include callback state
  - All mutable state
recommended: Traversal results
answer: Traversal results
decides: goals/pure-accumulation
---

I chose traversal results across owned code, including tests and tooling. The inventory records the reason for retaining each callback recorder, cache or lifecycle state. Replacing a recorder with an immutable collection behind a mutable reference would still leave a recorder.
