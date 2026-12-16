---
type: History
title: Data table step 2, what changed
description: How step 2 branded CalendarDay in the vendored @beep/schema, fixed each caller through the schema, and what that changed.
---

Branded: `CalendarDay` in `@beep/schema` decodes to a string branded `CalendarDay`; its encoded side stays a plain
string. Its doc block says so, with an example that decodes a written day to the branded day.

Recorded as source patches: `@beep/schema` is vendored, so the brand is six entries of `sourcePatches` in the vendor
command's `VendorSubset.data.ts`, each with its reason (this decision, and "unnecessary once beep-effect's
`CalendarDay` is branded itself"), applied by `bun run beep vendor sync` at the recorded commit, which wrote them
under `patches` in `vendor.json` and the "Patched on purpose" provenance line:

- `LocalDate.calendarDay.ts`: `S.brand("CalendarDay")`, and the doc block's lead, details and new example.
- `LocalDate.schema.ts`: `LocalDateFromString` writes its day through `CalendarDay.makeEffect`, since its encoded
  side is now the branded day.
- `test/LocalDate.calendarDay.test.ts`: the two expected days are made with `CalendarDay.make`.

The type test is `test/LocalDate.calendarDay.types.ts`, a compile-only file listed under `local` in `vendor.json`
(the vendored tests are hash-checked): a plain string where a `CalendarDay` is asked stays a type error under
`@ts-expect-error`, and a day decoded or made through the schema compiles.

Each caller fixed, each through the schema, no cast:

- `@beep/locale` `Entry.schema.ts`: the authoring day and its arbitrary write the day through
  `CalendarDay.makeEffect`.
- The repository CLI's `internal/time.ts`: `CivilDay` writes its day the same way.
- `@beep/table-schema`: its own `Day` goes; `DateValue`, `DayInput`'s value, `TotalScalar` and the day printer use
  `CalendarDay`. `Day` was exported, so the experiment's uses (fifteen files) now import `CalendarDay` from
  `@beep/schema/LocalDate`; the adapter's day identifiers are `CalendarDay`'s and `DateValue`'s, and the mapping test
  drops its `Day` row.
- No change needed: `catalog-contract`'s `IsoDate`, the CLI's `FrontmatterValue` and schema idioms, `kernel`'s
  `Text.schema.ts` and the UI's `calendar.tsx` (the last two do not import the day).

Finding: none changes behaviour. Every value that is written passed its own check first (a `LocalDate` is a day from
year 1 to 9999; the locale and CLI days are midnight UTC on a calendar day), so making it through `CalendarDay` writes
the same string. `TotalScalar`'s day member is now identified as `CalendarDay`, not `Day`.
