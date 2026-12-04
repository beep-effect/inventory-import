---
type: Decision
title: "The experiment groups by exact values, nested, with subtotals; the totals row covers every filtered row"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Exact groups, nested, with subtotals"
  - "Also dates by period and numbers by range"
  - "One level, exact values only"
recommended: "Exact groups, nested, with subtotals"
answer: "Exact groups, nested, with subtotals"
---

Question: how far do grouping and totals go in the experiment? The port describes four ways to group (an exact
value, numeric ranges, a fixed width, a date period) and count, sum, average, min, max and distinct
([report 01](../research/01-the-osdk-port.md)). Neither Signalt's table nor OSDK's groups rows; Signalt has a totals
row over the filtered rows ([report 03](../research/03-the-signalt-table.md),
[report 04](../research/04-osdk-table-and-filter-list.md)).

Answer: exact groups, nested, with subtotals. Rows group by the exact values of one or more columns (a category,
then a status). Each group is a row that opens and closes; it shows its count and, under each column, the
calculation chosen for that column in the totals row. The totals row covers every filtered row, not the page.
Grouping a date by a period or a number by a range waits for a screen that needs it. "I chose; the agent recommended
the same."

Rationale: it proves the tree of groups and the subtotal, the two things no reference shows, and leaves out the
rules for time zones and range boundaries that bucketed groups need. Rejected: dates by period and numbers by range
as well (a fuller proof of the grouping model, with those rules settled now); one level of exact values with no
subtotals (the smallest version, leaving the tree for later).

Reverse: a new decision that adds a bucketed grouping, with its rule for time zones or boundaries.
