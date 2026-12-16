---
type: Decision
title: "Metadata's one cast is a named exception"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#3
options:
  - "Allow this one cast, named"
  - "Drop the typed properties"
recommended: "Allow this one cast, named"
answer: "Allow this one cast, named"
---

Question: the table package keeps one cast, in `packages/foundation/ui-system/data-table/src/Metadata.rules.ts`, which produces `Present<Row[K]>` so each column
has the type of its row's field. The assertions law refuses every cast. What happens?

Answer: this one cast stays as a named exception with its reason, and columns keep their typed properties. "I chose;
the agent recommended the same."

Rationale: the typing lets a column's cell and filter know their field's type when the code compiles; without it the
check moves to run time. Rejected: dropping the typed properties.

Reverse: a new decision, or the cast goes when the type can be produced without it.
