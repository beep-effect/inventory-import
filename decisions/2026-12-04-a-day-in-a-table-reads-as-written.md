---
type: Decision
title: "A calendar day in a table cell reads as written, year-month-day"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "As written: 2024-01-03"
  - "The person's date format: Jan 3, 2024"
  - "Short: Jan 3, with the year when it is not this year"
recommended: "As written: 2024-01-03"
answer: "As written: 2024-01-03"
---

# A calendar day in a table cell reads as written, year-month-day

**Question.** How does a calendar day read in a cell of the new data table, for example "First received on"? The
Items page shows it as stored, year-month-day.

**Answer.** I chose As written: 2024-01-03. The agent recommended the same. A day's cell shows year-month-day in
tabular figures. A moment in time (a timestamp) is not a day and is not covered here.

**Rationale.** It is what the Items page shows today and what the file holds, so the table and the source agree. It
sorts as it reads, and no locale or time zone can shift it or swap its day and month. The person's own date format
reads more naturally and makes the table's text differ from the file's; a short numeric style would bring back the
03/04 ambiguity the import asks about. A short form without the year hides the year in a column that is compared
across years.

**Reversal.** A new decision that names the format; the day's cell is one component.
