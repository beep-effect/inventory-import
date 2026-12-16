---
type: Decision
title: "Competency queries walk the class hierarchy"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Follow type and subclass relationships in each query"
recommended: "Follow type and subclass relationships in each query"
answer: "Follow type and subclass relationships in each query"
governs:
  - packages/ontology/test/support/fixtures.ts
---

Each query follows type and subclass relationships in the committed ontology. The question suite runs independently of the reasoner, which retains its own verification gate.

[Original answer](../DECISIONS.md#27-how-a-competency-question-reaches-an-inferred-type-2026-11-26)
