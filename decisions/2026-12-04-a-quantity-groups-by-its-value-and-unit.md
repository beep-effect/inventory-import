---
type: Decision
title: "Rows grouped by a quantity group by its value and its unit together"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Two groups: value and unit"
  - "One group by the number"
  - "No grouping on such a column"
recommended: "Two groups: value and unit"
answer: "Two groups: value and unit"
---

# Rows grouped by a quantity group by its value and its unit together

**Question.** When rows of the new data table are grouped by a quantity that carries a unit (Qty on hand, whose
unit is read from UoM), are 10 EA and 10 BX one group or two? On the messy sample it is 130 groups against 125.

**Answer.** I chose two groups: value and unit. The agent recommended the same. A group of such a column is one
quantity in one unit, and Distinct counts the same way, so the number of groups equals the Distinct count beside it
(130 on the messy sample).

**Rationale.** Each group's subtotals then add like with like. One group by the number would mix units inside a
group, whose Sum and Average would read "Mixed units". Offering no grouping on such a column takes away a grouping
that has a plain meaning.

**Reversal.** A new decision that groups by the number alone; it is one rule that grouping and Distinct both read.
