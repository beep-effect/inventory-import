---
type: Decision
title: "The table graduates into a schemas package and a table package"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Two packages"
  - "One design-system library"
  - "Leave it in the scratchpad"
recommended: "Two packages"
answer: "Two packages"
---

Question: where does the data-table experiment graduate to? Research
[10, section 8](../research/10-the-definition-as-a-schema.md) proposes schemas below and the React table above.

Answer: two packages, each made with `bun run beep create-package`. One holds schemas only, with no React: the pruned
port, `TableDefinition`, the annotations and their augmentation. The other is a design-system library: the kit,
`checkDefinition` and the components. "I chose; the agent recommended the same."

Rationale: a contract package can then annotate its row and view schemas by importing the schemas package, without
importing React. Rejected: one design-system library (a contract package would import React to annotate a row);
leaving the code in the scratchpad and copying it per list.

Reverse: a new decision merging the two, before or after the first goal moves code.
