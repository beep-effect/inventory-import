---
type: Decision
title: "A blank is a missing value, an empty text or an empty list"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Missing, empty text or an empty list"
  - "Those, and text of only spaces"
  - "Only a missing value"
recommended: "Missing, empty text or an empty list"
answer: "Missing, empty text or an empty list"
---

# A blank is a missing value, an empty text or an empty list

**Question.** My three decisions on blanks say what a blank does (it sorts last, "is not" keeps it, a calculation
skips it), not what one is. The table read a missing value, an empty text and an empty list all as blank: on the
Items sample 45 of 155 rows have no tags, their Tags cell reads "Not set", Filled under Tags reads 110, "is empty"
keeps those 45 and they sort last. What is a blank?

**Answer.** I chose a missing value, an empty text or an empty list. The agent recommended the same. It is as
built: the 45 rows with no tags are blank.

**Rationale.** It is how the Items page reads a blank today (`IS NULL OR = ''`), and a row with no tags has nothing
to show. Counting text of only spaces as blank too would change what a stored value means for a case no row of the
sample holds. Only a missing value would make Tags read Filled 155 of 155 and leave the 45 rows without a word.

**Reversal.** A new decision that widens or narrows it; it is one predicate, `isBlank`.
