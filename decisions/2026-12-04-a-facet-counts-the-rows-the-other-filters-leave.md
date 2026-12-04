---
type: Decision
title: "A facet's count is the rows the other filters leave"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Rows the other filters leave"
  - "All rows, whatever is filtered"
  - "Both: 'n of N'"
recommended: "Rows the other filters leave"
answer: "Rows the other filters leave"
---

# A facet's count is the rows the other filters leave

**Question.** When a person opens a facet filter (say Category) on the new data table, what does the count beside
each value mean? The Items page shows counts for the whole organization today, whatever other filters are on. The
Signalt table shows no counts; OSDK's filter list counts the rows that match the other filters, with the facet's
own filter left out.

**Answer.** I chose Rows the other filters leave. The agent recommended the same. Each value's count is the rows
that match every other filter, leaving out this facet's own choice: "Fasteners 12" under Category means that
choosing it now shows 12 rows.

**Rationale.** It is what the person is asking when they open the list, and a count never promises rows that
choosing the value would not show. An all-rows count is stable and cheap, but a value can read 12 and show none.
Showing both ("3 of 12") is the most informative and the densest, with two numbers a value in a narrow popup. The
rule holds first in the experiment, over rows the page holds. On the Items page it changes the numbers a person
sees, from the organization's totals to filtered counts, on the day the new table replaces the old one there; that
day is said in the goal that does it.

**Reversal.** A new decision that keeps whole-list counts, or shows both; the facet's query drops or doubles its
filter.
