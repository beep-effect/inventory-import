---
type: Decision
title: "Five data types get an editor in the first editing slice"
date: 2026-12-04
state: answered
chose: benjamin
asked: chat
decides: explorations/data-table
options:
  - "The five the Items table edits"
  - "Eleven, with editable sample rows"
  - "Twelve, a timestamp too"
recommended: "The five the Items table edits"
answer: "The five the Items table edits"
---

# Five data types get an editor in the first editing slice

**Question.** The Items table needs five editors: a yes or no, a whole number, a decimal for money, text with a
code picked from its values, and a date. The table knows thirteen data types, and the "Every type" tab shows them
all but holds sample rows nobody stores. Which data types get an editor in this slice?

**Answer.** I chose the five the Items table edits. The agent recommended the same. Boolean, Integer, Decimal,
String and Date get an editor; a column of another type does not edit until a table needs it.

**Rationale.** Every editor built is one a person can see and use on the Items table. Eleven would mean a writable
store for the sample rows and six editors with no real column yet. A timestamp too would need its own answers on
the zone and the clock.

**Reversal.** A new decision that adds types; which types edit is one policy with a row for each of the thirteen.
