---
type: Decision
title: "IsoDate keeps its year-1000 floor in UnitCost's shape, drawn from CalendarDay"
date: 2026-12-03
state: answered
---

`CalendarDay` reached `@beep/schema` (beep-effect#3730, merged as ea60abd2) with years 0001 to 9999, and the import keeps
a floor of year 1000 on top ([the calendar day goes upstream](2026-12-03-a-calendar-day-goes-to-beep-schema-upstream-first.md)).
catalog-contract's item values are drawn for tests with no discard ("draws 100 values without a discard"), and 917 of
2000 days drawn from `CalendarDay` fall before year 1000, so a check added on top would throw nearly half away. Asked
by dialog on 2026-12-03.

- Question: how does `IsoDate` apply the floor?
- Answer: "UnitCost's shape, local (Recommended)". `IsoDate` decodes `CalendarDay` into a declared day from year 1000.
  Its test values are drawn from `CalendarDay` with 2000 added to a year before 1000: a year and the year 2000 later
  are leap years alike, since 2000 divides by 400, so every drawn value is still a day. It stays a string on the wire;
  stored rows and the reading of a file's dates are unchanged. The API document shows `CalendarDay`'s pattern, which
  allows years from 0001, while the server refuses them. I chose; the agent recommended the same.
- Rejected: a second beep-effect pull request adding a year-1000 pattern beside `CalendarDay`; keeping the local
  pattern with a test that it agrees with `CalendarDay`; the floor upstream after all (it would reverse the earlier
  answer and change `LocalDate` for its users).
- Reverse: `IsoDate.value.ts` takes back its own pattern from git history.
