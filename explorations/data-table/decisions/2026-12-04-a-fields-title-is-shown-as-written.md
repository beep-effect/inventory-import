---
type: Decision
title: "A field's title is shown as written; only a label made from a field's name is sentence-cased"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "As written"
  - "Sentence-cased, as today"
recommended: "As written"
answer: "As written"
---

Question: a field's label can come from its schema's `title` annotation. The adapter sentence-cases every label it
derives, which would turn a title written "SKU" into "Sku"
([report 10](../research/10-the-definition-as-a-schema.md)). No field has a title yet, so no heading changes either
way. How is a field's title shown?

Answer: as written. A title is its owner's words: "SKU" stays "SKU". Only a label made from a field's name
(`quantityOnHand`) is sentence-cased. "I chose; the agent recommended the same."

Rationale: the table invents nothing, an owner can write an acronym, and the annotations and the builder give the
same heading for the same field. Rejected: sentence-casing every derived label, title or not (one rule, and the same
field would read "SKU" through the builder and "Sku" through its annotation).

Reverse: a new decision that cases titles; it is one line where the adapter reads a field's words.
