---
type: Decision
title: "The table's cells are written in the reader's chosen language"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#3
options:
  - "Cells in the reader's language too"
  - "Slider back to English"
  - "Leave the mismatch for now"
recommended: "Cells in the reader's language too"
answer: "Cells in the reader's language too"
---

Question: the new table's cells write numbers, money and dates in English for every reader (`Formatted.rules.ts`
fixes them to English); the slider's bounds now follow the reader's chosen language
([decision](2026-12-05-the-sliders-bounds-are-written-in-the-readers-language.md)), so a Spanish reader sees
"12.500,5" on the slider beside "12,500.5" in a cell. How do the cells read?

Answer: the cells, the totals and the slider all write through the reader's `Formatters`, so a Spanish reader sees
"12.500,5" everywhere and an English reader sees no change. "I chose; the agent recommended the same."

Rationale: one rule for the whole table. The question before this one said the cells already followed the reader;
they did not, and this answer settles it. Rejected: the slider back to English, which keeps everything English;
leaving the mismatch until step 7.

Reverse: a new decision.
