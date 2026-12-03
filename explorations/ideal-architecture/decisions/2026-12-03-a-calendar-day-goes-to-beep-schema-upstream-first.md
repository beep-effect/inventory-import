---
type: Decision
title: "A calendar day goes to @beep/schema upstream first, then is vendored back"
date: 2026-12-03
state: answered
---

`packages/catalog/contract/src/Item/values/IsoDate.value.ts` holds `IsoDate` (a year-month-day string that is on the
calendar, years 1000 to 9999, checked by one pattern that tests also draw from), `calendarDayPattern` and `isoDate`
(a day from year, month and day, or none). It names nothing of the catalog. Two Item fields use it
(`ItemFields.value.ts`, `Stocking.value.ts`) and the import's cell reading (`CellReading.rules.ts`).

`effect/DateTime` does not replace it. A `DateTime` is a moment in time, and Effect v4 has no type for a plain calendar
day. Building one from year, month and day rolls an impossible day forward without saying so: 2026-02-30 becomes
2026-03-02, a change the import rules forbid.

beep-effect's `@beep/schema` already has `LocalDate`, a `{ year, month, day }` class with `LocalDateFromString`. It
is weaker than `IsoDate`: its `day` is 1 to 31 in every month, so `LocalDate.make({ year: 2024, month: 2, day: 31 })`
is accepted and its generated values include days that do not exist; its years run from 1; a failure is a bare
`InvalidType` with no words. Asked by dialog on 2026-12-03.

- Question: where should the calendar-day schema live?
- Answer: "Upstream, then vendor (Recommended)". A beep-effect pull request adds the string check to `@beep/schema`
  and makes `LocalDate`'s day check use it: 31 February refused, the failure in words. `bun run beep vendor sync`
  brings it here, and catalog-contract imports it from `@beep/schema`. The stored value stays a string. I chose; the
  agent recommended the same.
- Rejected: a `local` file in the vendored copy (it would drift from upstream `LocalDate`, the two disagreeing on which
  days exist); leave it in catalog-contract until a second context needs a day.
- Unlike [Wire](2026-12-01-wire-moves-to-beep-schema-as-a-local-file.md), which went in as a local file first,
  because upstream already has a calendar-day module that would disagree with a local one.
- Reverse: keep `IsoDate.value.ts` in catalog-contract and drop the vendored module.
