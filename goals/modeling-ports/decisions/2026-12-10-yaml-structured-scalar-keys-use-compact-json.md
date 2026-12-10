---
type: Decision
title: "YAML structured scalar keys use compact JSON"
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options:
  - "Use compact JSON for structured values"
  - "Keep upstream object coercion with a narrow exception"
  - "Reject structured scalar values"
recommended: "Use compact JSON for structured values"
answer: "Use compact JSON for structured values"
decides: goals/modeling-ports
---

# YAML structured scalar keys use compact JSON

## Question

How should YAML identify a scalar key whose resolved value is a plain object or array?

## Answer

Use compact JSON. Upstream at `aeeca4c8146` expects `o:[object Object]` for an empty object, which also makes plain objects with different contents collide. The port gives `{}` the identity `o:{}`. A string containing the two braces keeps its string identity, `s:{}`.

Two structured scalar keys are duplicates when their compact JSON text matches. For example, two keys containing `{"a":1}` produce one duplicate warning, while `{"a":1}` and `{"a":2}` are distinct. Object properties retain their serialization order, and array elements retain their sequence order. Duplicate diagnostics show the same JSON text without the identity prefix.

- Lands with [modeling-ports](../SPEC.md).
