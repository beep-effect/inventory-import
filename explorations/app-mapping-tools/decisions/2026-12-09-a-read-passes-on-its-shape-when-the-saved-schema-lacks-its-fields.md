---
type: Decision
title: "A read passes on its shape when the saved schema lacks its fields"
date: 2026-12-09
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Reads pass on shape"
  - "Reads pass, named fields only"
  - "Hold the walk"
recommended: "Reads pass on shape"
answer: "Reads pass on shape"
---

# A read passes on its shape when the saved schema lacks its fields

I chose; the agent recommended the same.

A target's documented API answers introspection with its public schema. The target's own web app, signed in, asks
for fields that schema does not list, and no request the mapping allows can fetch the larger schema. Every GraphQL
document was validated against the saved schema, so the app's first query was refused and the walk could not start.

- A `query` still has to parse within the token limit, be one named operation, ask for no introspection field
  (`__schema`, `__type`) and use no directive but `@skip` and `@include`. If the saved schema does not validate it,
  it passes on that shape, and the capture prints, once, where it went and the first validation messages.
- A `mutation` and a `subscription` are validated against the saved schema in full, and a write still needs a listed
  rule.

Reads are not checked field by field any more; writes stay as strict as before.
