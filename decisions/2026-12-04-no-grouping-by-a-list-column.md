---
type: Decision
title: "Rows are not grouped by a list column"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "No grouping by a list"
  - "Group by element"
  - "Group by the whole list"
recommended: "No grouping by a list"
answer: "No grouping by a list"
---

# Rows are not grouped by a list column

**Question.** A list column such as Tags: the new table already filters and facets it by element ("has any of",
counts per tag; on the messy sample 45 of 155 rows have no tag). May a person also group rows by such a column,
which would put a row with three tags into three groups?

**Answer.** I chose no grouping by a list. The agent recommended the same. Filters and facets read a list by
element; grouping is not offered on a list column.

**Rationale.** Group counts then always add up to the rows shown, and subtotals add up to the total. Grouping by
element puts one row in several groups, so neither adds up, however clearly the screen says so. Grouping by the
whole list ("fragile, kitted" as one group) adds up but makes many small groups nobody asked for.

**Reversal.** A new decision that names which of the two groupings a list gets, and what the screen says about
counts that no longer add up.
