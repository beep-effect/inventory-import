---
type: Decision
title: "An average of a money column is rounded to the column's own decimals and reads as money"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "The column's own decimals: $132.7742"
  - "Every digit: $132.774201"
  - "Cents: $132.77"
recommended: "The column's own decimals: $132.7742"
answer: "The column's own decimals: $132.7742"
---

# An average of a money column is rounded to the column's own decimals and reads as money

**Question.** In the totals row of the new data table, an average of money can need more decimals than a cost
holds. Over all 155 items of the messy sample the exact average Unit cost is 132.774201; a unit cost holds up to 4
decimals, and one is $3.3756. How does an average of a money column read?

**Answer.** I chose the column's own decimals: $132.7742. The agent recommended the same. The average is rounded
half to even to the most decimals a value of the column may hold (4 for a unit cost), and is drawn as money like the
cells above it.

**Rationale.** It reads as money in every slice, and it is exact to the precision the data holds. Every digit
($132.774201) is longer than any cell of the column. Cents ($132.77) drops digits the column's own cells show.

**Reversal.** A new decision that names another number of decimals; it is one rule of the totals.
