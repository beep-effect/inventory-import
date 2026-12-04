---
type: Decision
title: "A total of a column in mixed units reads Mixed units, with no number"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "\"Mixed units\", no number"
  - "One sum per unit"
  - "One sum, whatever the units"
recommended: "\"Mixed units\", no number"
answer: "\"Mixed units\", no number"
---

# A total of a column in mixed units reads Mixed units, with no number

**Question.** The new table's totals row can sum a number column over every filtered row. Quantity on hand holds a
different unit row by row: on the messy sample EA on 63 rows, BX on 44, KG on 20, M on 15 and L on 13. What does
the totals row show for the sum or the average of such a column?

**Answer.** I chose "Mixed units", no number. The agent recommended the same. Sum and Average show a number only
when every filtered row shares one unit; otherwise the cell reads "Mixed units". When a filter leaves one unit,
the number appears by itself.

**Rationale.** A total adds only like with like (`docs/ui.md`): nobody is shown 3,911 boxes added to 82 litres.
One sum per unit is always true but puts up to five values in one cell on this sample. One sum whatever the
units, which the port's policy allows on any number, is a number that means nothing.

**Reversal.** A new decision that names a sum per unit; it is one rule of the totals.
