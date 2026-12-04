---
type: Decision
title: "Distinct of a list column counts its distinct elements"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Distinct tags, by element"
  - "Distinct lists"
recommended: "Distinct tags, by element"
answer: "Distinct tags, by element"
---

# Distinct of a list column counts its distinct elements

**Question.** In the new data table's totals row, Tags holds a list per row ("fragile, kitted"). Does Distinct
count the distinct tags or the distinct lists? On the messy sample's 155 rows it reads 11 by tag.

**Answer.** I chose distinct tags, by element. The agent recommended the same. Distinct of a list column counts
each element once across the filtered rows.

**Rationale.** It is the same set of values the column's facet lists, and filters and facets already read a list
by its elements. Counting distinct lists would match what the cells show and disagree with the facet beside it.

**Reversal.** A new decision that counts lists; it is one rule of the totals.
