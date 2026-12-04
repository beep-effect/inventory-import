---
type: Decision
title: "A fixed set of codes reads in its owner's words, and as stored where the owner gives none"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "The owner's words, else the stored value"
  - "Sentence case by default"
  - "Always the stored value"
recommended: "The owner's words, else the stored value"
answer: "The owner's words, else the stored value"
---

# A fixed set of codes reads in its owner's words, and as stored where the owner gives none

**Question.** When a column's values are a fixed set of codes (an item's category: RawMaterials, FinishedGoods and
the rest), what does the new data table show? The Items page shows the catalog's own words for a category
("raw-materials").

**Answer.** I chose The owner's words, else the stored value. The agent recommended the same. The package that owns
the values supplies their words, through its value type or a column's override, and the table shows those. Where
no words are supplied, the cell shows the value as it is stored.

**Rationale.** The words a person reads are set once, by the package that owns the values, so a category reads the
same in the table as on the Items page. The table invents nothing: turning a code into sentence case by itself
would be a guess that can differ from the owner's words. The stored value alone, always, would make every table
write an override for every such column. Words as data, in the person's language, come from the locale work and
arrive the same way.

**Reversal.** A new decision that gives the table a default wording for a code.
