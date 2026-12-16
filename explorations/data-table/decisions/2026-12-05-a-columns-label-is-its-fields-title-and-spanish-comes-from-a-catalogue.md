---
type: Decision
title: "A column's label is its field's title, and its Spanish comes from a words catalogue"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#1
options:
  - "Field annotation + words catalogue"
  - "Each definition writes it"
  - "Property name only"
recommended: "Field annotation + words catalogue"
answer: "Field annotation + words catalogue"
---

Question: where does a table column's label come from, and how is it said in Spanish?

Answer: the schema field's title annotation gives the label, shown as written
([decision](2026-12-04-a-fields-title-is-shown-as-written.md)); a words catalogue in `@beep/locale` gives the
Spanish. With neither, the property name in sentence case, as built. "I chose; the agent recommended the same."

Rationale: the label lives with the data model and its translation with the other screen words. Rejected: each
definition writing every label in each language, which labels one column again in every table; the property name
only, which has no Spanish and no business wording.

Reverse: a new decision moving labels into the definition.
