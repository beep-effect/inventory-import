---
type: Decision
title: "A picked day reads in words, in the reader's language, on its filter"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "In words, in the reader's language"
  - "As written, like the cells"
  - "In English words, exactly as today's"
recommended: "In words, in the reader's language"
answer: "In words, in the reader's language"
superseded_by:
  - "decisions/2026-12-04-a-picked-days-month-is-written-in-full#the example Jan 3, 2024 with a short month"
---

# A picked day reads in words, in the reader's language, on its filter

**Question.** After a day is picked on First received, today's Items table writes it on the filter's button in
English words, "Jan 3, 2024", fixed to en-US. The new table wrote it as the cells show a day, "2024-01-03", which
is one place where it did not read as today's. How should a picked day read on the filter's button?

**Answer.** I chose in words, in the reader's language. The agent recommended the same. An English reader sees
"Jan 3, 2024", exactly as today's; a Spanish reader sees the same day in Spanish words. The cells keep
year-month-day, as I decided for them.

**Rationale.** The button reads as today's for today's readers and is no longer fixed to English. As written would
say the day the way the column does but differ from today's table. English words for every reader would be
identical to today's and stay English when the app is read in Spanish.

**Reversal.** A new decision that names another form; it is one rule, `daysLabel`.
