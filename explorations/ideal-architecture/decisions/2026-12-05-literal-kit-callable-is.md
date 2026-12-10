---
type: Decision
title: A literal kit's guard checks the whole value and each literal
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Callable is
  - Use isValue
  - Use a Type view
recommended: Callable is
answer: Callable is
decides: goals/schema-owned-operations
---

Keep per-literal predicates such as `Kit.is.Ready(input)` and let `Kit.is(input)` check membership in the whole schema. Verify keyed lookup and enumeration, including collisions with function property names. This lets a consumer use the same operation name for a literal kit as for another schema.
