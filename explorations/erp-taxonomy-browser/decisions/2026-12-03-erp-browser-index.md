---
type: Decision
title: "Build a public vocabulary index from the kernel"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Build-time index"
  - "Runtime API"
  - "OWL and SKOS files"
recommended: "Build-time index"
answer: "Build-time index"
---

# Build a public vocabulary index from the kernel

**Question.** How does the standalone browser get its terms?

**Answer.** Build-time index.

**Rationale.** A static index derived from the canonical TypeScript vocabulary preserves facts such as a property’s value scheme. Benjamin chose it over a new API or a Turtle-only projection.

**To reverse.** Change the delivery contract and recheck field coverage before replacing the index.
