---
type: Decision
title: "A search that finds nothing offers Show all, which clears the search and the filters"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#4
options:
  - "Show all: clear search and filters"
  - "Clear the search only"
recommended: "Show all: clear search and filters"
answer: "Show all: clear search and filters"
---

Question: when a search on the new table finds nothing, it said "Nothing matches “x” with these filters." with a
button "Clear the search" that cleared only the search; today's lists offer "Show all", which clears the search and
the filters. It holds for every list on the new table. What does the button do?

Answer: as today. The button reads "Show all" and clears the search and the filters when a filter is set, and "Clear
the search" when only a search is. I chose; the agent recommended the same.

Rationale: one click brings every row back. Rejected: clearing the search only, which can leave the list empty after
the click.

Reverse: a new decision.
