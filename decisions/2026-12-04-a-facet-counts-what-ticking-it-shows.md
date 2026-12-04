---
type: Decision
title: "Under the any join, a facet's count is the rows shown if the value is ticked"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Rows shown if ticked"
  - "As under \"all\""
  - "All rows with the value"
recommended: "Rows shown if ticked"
answer: "Rows shown if ticked"
---

# Under the any join, a facet's count is the rows shown if the value is ticked

**Question.** In the new data table [a facet's count is the rows the other filters
leave](2026-12-04-a-facet-counts-the-rows-the-other-filters-leave.md). That is clear when the filters join by
"all". When the join is "any" ([one switch](2026-12-04-chips-join-by-one-switch.md)), what does the number beside a
facet value count, for example "supplies 37" in Category?

**Answer.** I chose Rows shown if ticked. The agent recommended the same. The number is how many rows the table
would show if that value were ticked and nothing else changed, under either join.

**Rationale.** The count keeps one meaning: what choosing the value gives. Counting as under "all" whatever the
join is simpler to explain, but under "any" the number would no longer match what ticking shows. Counting every
held row with the value is what a held list's facets show today, and says nothing about the other filters.

**Reversal.** A new decision that names the other count; it is one rule of the interpreter.
