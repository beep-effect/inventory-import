---
type: Decision
title: "A class instance is copied with Struct.assign, never spread"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Struct.assign"
  - "Explicit fields"
  - "Per-class copy method"
recommended: "Struct.assign"
answer: "Struct.assign"
---

I chose to make oxlint's type-aware `typescript/no-misused-spread` a law, as an error, over every code file git would
commit (the scratchpad included, `.agents/` left out), with nothing that turns it off. The agent recommended the same.

On `main` at f55a081d7 the rule found 898 spreads: 891 of a class instance, 4 of an iterable and 3 of a string. 459
were the copy-with-changes idiom `X.make({ ...x, field: v })` on Schema classes. A class instance is now copied with
Effect's own named merge: `X.make(Struct.assign(x, { field: v }))` (`effect/Struct`). It copies the same own fields the
spread did, so no behaviour changes; the law refuses the bare spread. I chose this over writing every field out (891
hand rewrites, where leaving an optional field out compiles and drops its value) and over a copy method on every
Schema class (a schema-level design first).
