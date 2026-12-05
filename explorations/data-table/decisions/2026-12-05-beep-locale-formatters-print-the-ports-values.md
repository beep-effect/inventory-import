---
type: Decision
title: "@beep/locale's Formatters print the port's numbers, zoned dates and relative times"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#1
options:
  - "Extend @beep/locale"
  - "Move printing to step 3"
  - "Ledger the three lines"
recommended: "Extend @beep/locale"
answer: "Extend @beep/locale"
---

Question: three lines of the port's value printer build `Intl.NumberFormat`, `Intl.DateTimeFormat` in a named zone
and `Intl.RelativeTimeFormat` with the reader's locale. The locale-format law wants the reader's `Formatters` from
`@beep/locale`, which offer only a count, money in dollars, a day, a moment, a list and plurals. What happens?

Answer: `@beep/locale`'s `Formatters` gain a number formatter that takes options (units, compact, percent,
grouping), date parts in a zone and a relative time, and the port's `FormatContext` carries `Formatters` in place of
a locale string, in step 1. "I chose; the agent recommended the same."

Rationale: the reader's formatting has one home, and the table package would meet the same law in step 3.
Rejected: moving the printer to step 3; an exception for the three lines.

Reverse: a new decision moving the formatters out of `@beep/locale`.
