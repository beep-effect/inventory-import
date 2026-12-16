---
type: Decision
title: "@beep/locale gains the table's sort order"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#3
options:
  - "Add that collator to @beep/locale"
  - "Use Formatters.order as it is"
recommended: "Add that collator to @beep/locale"
answer: "Add that collator to @beep/locale"
---

Question: the table sorts text with a collator that ignores case and accents and orders numbers inside text ("Item 2"
before "Item 10"). The locale-format law asks for `@beep/locale`'s `Formatters`, whose order is stricter. Which way?

Answer: `@beep/locale` gains a sort order with base sensitivity and numeric order, and the table sorts through it, so
the order stays as built ([text sorts in the person's language](../../../decisions/2026-12-04-text-sorts-in-the-persons-language.md)).
"I chose; the agent recommended the same."

Rationale: the reader's locale stays the one source of how text is compared, and the order people saw in the
experiment is kept. Rejected: `Formatters.order` as it is, which makes case and accents count and can put "Item 10"
before "Item 2".

Reverse: a new decision.
