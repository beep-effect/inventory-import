/** Date formatting across a local year boundary within a single UTC year.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { afterAll, expect, it, vi } from "vitest"

vi.hoisted(() => vi.stubEnv("TZ", "America/Los_Angeles"))

import { dateOfIsoDay, day, isoDayOf, whenShort } from "@inventory/ui/Dates.rules"
import { parseLocalDate, parsePastedCellValue } from "@inventory/ui/components/data-grid/data-grid-utils"
import { matchesFilter } from "@inventory/ui/components/data-table/data-table-filters"

afterAll(() => vi.unstubAllEnvs())

it.each([
  { name: "day", format: day },
  { name: "whenShort", format: whenShort }
])("$name shows the year only for a date outside the current local year", ({ format }) => {
  const now = DateTime.makeUnsafe("2026-01-01T09:00:00Z")
  const current = DateTime.makeUnsafe("2026-01-01T08:15:00Z")
  const previous = DateTime.makeUnsafe("2026-01-01T07:45:00Z")

  const currentLabel = format(current, now)
  const previousLabel = format(previous, now)
  const currentDay = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
  const previousDay = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })
  expect(currentLabel).toContain(currentDay.format(DateTime.toDateUtc(current)))
  expect(currentLabel).not.toContain("2026")
  expect(previousLabel).toContain(previousDay.format(DateTime.toDateUtc(previous)))
  expect(format(now)(current)).toBe(currentLabel)
  expect(format(now)(previous)).toBe(previousLabel)
  expect(format(current, previous)).toContain("2026")
})

it("filters the entire 23-hour spring day in the reader's local calendar", () => {
  const filter = { variant: "date", operator: "eq", value: "2026-03-08" } as const
  expect(matchesFilter("2026-03-08T07:59:59.999Z", filter)).toBe(false)
  expect(matchesFilter("2026-03-08T08:00:00.000Z", filter)).toBe(true)
  expect(matchesFilter("2026-03-09T06:59:59.999Z", filter)).toBe(true)
  expect(matchesFilter("2026-03-09T07:00:00.000Z", filter)).toBe(false)
})

it("reads an old numeric boundary and compares UTC cell values across a repeated hour", () => {
  const filter = {
    variant: "date",
    operator: "isBetween",
    value: ["1793516400000", "2026-11-01"]
  } satisfies Parameters<typeof matchesFilter>[1]
  expect(matchesFilter(DateTime.makeUnsafe("2026-11-01T08:30:00.000Z"), filter)).toBe(true)
  expect(matchesFilter(DateTime.makeUnsafe("2026-11-01T09:30:00.000Z"), filter)).toBe(true)
  expect(matchesFilter("2026-11-02T08:00:00.000Z", filter)).toBe(false)
})

it("hands a browser-local clipboard instant to the grid's native Date boundary", () => {
  const midnight = DateTime.toDateUtc(DateTime.makeUnsafe("2026-03-08T08:00:00.000Z"))
  expect(parsePastedCellValue("2026-03-08T00:00:00", { variant: "date" })).toEqual({ value: midnight })
  expect(parseLocalDate("2026-3-8")).toEqual(midnight)
  expect(parseLocalDate("2026-02-30")).toBeNull()
})

it("writes the local calendar day of an evening west of UTC, not the UTC day", () => {
  const evening = DateTime.toDateUtc(DateTime.makeUnsafe("2026-03-09T06:30:00.000Z"))
  expect(isoDayOf(evening)).toBe("2026-03-08")
  expect(isoDayOf(DateTime.toDateUtc(DateTime.makeUnsafe("2026-03-08T08:00:00.000Z")))).toBe("2026-03-08")
})

it("reads a calendar day back as local midnight and refuses text that is not a real day", () => {
  const midnight = DateTime.toDateUtc(DateTime.makeUnsafe("2026-03-08T08:00:00.000Z"))
  expect(O.getOrNull(dateOfIsoDay("2026-03-08"))).toEqual(midnight)
  expect(O.getOrNull(O.map(dateOfIsoDay("2026-11-01"), isoDayOf))).toBe("2026-11-01")
  expect(O.isNone(dateOfIsoDay("2026-02-30"))).toBe(true)
  expect(O.isNone(dateOfIsoDay("2026-3-8"))).toBe(true)
  expect(O.isNone(dateOfIsoDay("2026-03-08T00:00:00"))).toBe(true)
  expect(O.isNone(dateOfIsoDay(""))).toBe(true)
})
