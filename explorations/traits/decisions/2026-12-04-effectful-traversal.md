---
type: Decision
title: Effectful traversals in the accumulator migration
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - Include them
  - Pure inputs only
recommended: Include them
answer: Include them
decides: goals/pure-accumulation
---

I included effectful traversals that build a result. File reads, service calls and streams keep their sequencing, failure behavior and resource lifetime. The result collection can use a pure transformation or a sequential Effect traversal.
