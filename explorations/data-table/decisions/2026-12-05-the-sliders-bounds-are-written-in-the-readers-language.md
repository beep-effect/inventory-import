---
type: Decision
title: "The slider filter's bounds are written in the reader's chosen language"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#3
options:
  - "The reader's chosen language"
  - "English, as now"
recommended: "The reader's chosen language"
answer: "The reader's chosen language"
---

Question: the slider filter shows its bounds as numbers. Before the move into `@inventory/data-table` it wrote them
in the browser's language; the locale-format law refuses the browser's language, so they were written in English.
Which language do the bounds use?

Answer: the reader's chosen language, through the reader's `Formatters`, as the picked days and every other number in
the table are. "I chose; the agent recommended the same."

Rationale: the slider then agrees with the cells beside it. Rejected: English, which shows a Spanish reader "1,250"
in the slider beside "1.250" in the cells.

Reverse: a new decision.
