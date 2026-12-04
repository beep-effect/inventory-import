---
type: Decision
title: "A negative filter keeps a row whose value is blank"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Kept"
  - "Left out"
recommended: "Kept"
answer: "Kept"
---

# A negative filter keeps a row whose value is blank

**Question.** In the new data table, when a person filters "First received on is not 2024-01-03" or "Category is
none of supplies", are rows with nothing in that column kept? On the messy sample 22 of 155 rows have no
first-received day (AME-7813, Copper Void Fill, is one).

**Answer.** I chose Kept. The agent recommended the same. A row with no value is "not 2024-01-03": "is not", "is
none of" and a negated range keep it. A comparison itself never matches a blank, so "is 2024-01-03" and "is before
2024-01-03" leave it out.

**Rationale.** It is what the Items page's SQL does today (`IS NOT`, and `NOT LIKE` with `OR IS NULL`), so a list
keeps its rows when it moves to the new table. Left out, as SQL's three-valued logic has it, makes the 22 rows
vanish from every negative filter on that column, and a person must add "or is not set" to see them again.

**Reversal.** A new decision that names the other reading; it is the interpreter's one rule for a negation.
