---
type: Decision
title: "A picked day's month is written in full on its filter, as today's"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Month in full"
  - "Short month"
recommended: "Month in full"
answer: "Month in full"
supersedes:
  - "decisions/2026-12-04-a-picked-day-reads-in-words-on-its-filter#the example Jan 3, 2024 with a short month"
---

# A picked day's month is written in full on its filter, as today's

**Question.** My decision that a picked day reads in words on its filter says an English reader sees "Jan 3,
2024", exactly as today's. The example was wrong: today's Items button writes the month in full, "January 3,
2024". The two cannot both hold. Which does the new table's filter button show?

**Answer.** I chose the month in full. The agent recommended the same. An English reader sees "February 27, 2024",
exactly as today's button; a Spanish reader sees "27 de febrero de 2024". The rest of that decision stands: in
words, in the reader's language, and the cells keep year-month-day.

**Rationale.** The aim of that decision was a button that reads as today's for today's readers, and the new table
is to look the same as today's. A range is longer on the button ("January 1, 2024 - June 30, 2024"). The short
month is shorter but differs from today's table.

**Reversal.** A new decision that names the short month; it is one option in the rule that writes the day
(`dayInWords`).
