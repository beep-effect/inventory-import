---
type: Decision
title: "A calculation skips rows whose value is blank"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Skipped"
  - "Blank counts as zero or a value"
recommended: "Skipped"
answer: "Skipped"
---

# A calculation skips rows whose value is blank

**Question.** How does a calculation in the new table's totals row treat rows whose value is blank? On the messy
sample 22 of 155 rows have no first-received day, and some rows have no tags.

**Answer.** I chose Skipped. The agent recommended the same. Sum, average, lowest, highest and the distinct count
read only the rows that have a value. A blank is not one more distinct value. A calculation over only blanks
reads "Not set", not 0. A separate calculation, Filled, says how many rows had a value (133 of 155 for the day).

**Rationale.** An average that divides by rows with nothing in them drops whenever data is missing, and a sum of
0 reads as a fact about the stock. The port has a metric over nothing as nothing to compute from.

**Reversal.** A new decision that names the other reading; it is one rule of the aggregation.
