---
type: Decision
title: "A picked day is read against a timestamp in the reader's own zone"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "The reader's browser zone"
  - "UTC"
  - "The organization's zone"
recommended: "The reader's browser zone"
answer: "The reader's browser zone"
---

# A picked day is read against a timestamp in the reader's own zone

**Question.** The Added column holds a moment in time, and its calendar filter and the quick ranges (Last 7 days,
This month) pick days. A day was read in the zone of the browser of the person looking, as today's Items filter
does, so an item added at 23:30 in Chicago on December 3 is on December 3 in Chicago and on December 4 in London.
In which zone is a picked day read?

**Answer.** I chose the reader's browser zone. The agent recommended the same. It is as built and as today's Items
filter: each person filters by their own calendar, and "today" is the day their clock says.

**Rationale.** A person reads a day as their own. UTC would give everyone the same rows for the same link, but
"today" would end at six in the evening in Chicago. The organization's zone would give one calendar to an
organization, but no such setting exists; it would be a new organization setting.

**Reversal.** A new decision that names UTC or an organization's zone; every instant a day becomes is made in one
place, `table/DayOnInstant.rules.ts`.
