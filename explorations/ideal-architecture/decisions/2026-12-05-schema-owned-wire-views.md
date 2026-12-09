---
type: Decision
title: A schema owns its named wire views
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - When it has meaning
  - Name every composite
  - Existing owners only
recommended: When it has meaning
answer: "I like `static readonly FromJson = S.fromJsonString(S.Unknown)` then one could even attach statics to that `MySchema.FromJson.decodeEffect` etc, etc."
decides: goals/schema-owned-operations
---

A schema can own a named schema for another representation. The view exposes its own used operations, as in `MySchema.FromJson.decodeEffect(text)`. The argument of `S.fromJsonString` determines what a successful decode returns. Keep the accepted wire format and decoded value when moving an existing operation.
