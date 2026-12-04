---
type: Decision
title: "Sum, Average, Min, Max and Median all read Mixed units when the rows hold more than one unit"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "All five read Mixed units"
  - "Only Sum and Average"
  - "Only while the unit shows"
recommended: "All five read Mixed units"
answer: "All five read Mixed units"
---

# Sum, Average, Min, Max and Median all read Mixed units when the rows hold more than one unit

**Question.** In the totals row of the new data table, Qty on hand holds a different unit row by row: on the
messy sample's 155 rows EA 63, BX 44, KG 20, M 15 and L 13. I had chosen that Sum and Average read "Mixed units"
there ([a total adds only like with like](2026-12-04-a-total-adds-only-like-with-like.md)). Do Min, Max and Median
read "Mixed units" too?

**Answer.** I chose all five. The agent recommended the same. Sum, Average, Min, Max and Median show a number only
when the filtered rows that hold a value share one unit; otherwise the cell reads "Mixed units". The unit is the
one the column's own definition reads, whatever format the person chose to draw it in. Count, Filled and Distinct
are unaffected. Under UoM = EA the row reads Sum 135,602 EA and Median 2,078 EA.

**Rationale.** A lowest of 0 among boxes and litres compares nothing. Showing the one row a Min or Max picks, with
that row's unit, would print a true value from a comparison that ran across units. Following only the format on
screen would let a person hide the unit and get a bare number across all of them.

**Reversal.** A new decision that lets Min, Max or Median show the picked row's value with its unit; it is one
rule of the totals.
