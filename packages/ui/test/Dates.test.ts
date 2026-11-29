/** Date formatting across a local year boundary within a single UTC year.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { afterAll, afterEach, expect, it, vi } from "vitest"

vi.hoisted(() => vi.stubEnv("TZ", "America/Los_Angeles"))

import { day, whenShort } from "@inventory/ui/Dates"

afterEach(() => vi.useRealTimers())
afterAll(() => vi.unstubAllEnvs())

it.each([day, whenShort])("%s shows the year only for a date outside the current local year", (format) => {
  vi.useFakeTimers()
  vi.setSystemTime(DateTime.toEpochMillis(DateTime.makeUnsafe("2026-01-01T09:00:00Z")))
  const current = "2026-01-01T08:15:00Z"
  const previous = "2026-01-01T07:45:00Z"
  const read = S.decodeResult(S.DateTimeUtcFromString)

  const currentLabel = format(current)
  const previousLabel = format(previous)
  const currentDay = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
  const previousDay = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })
  expect(currentLabel).toContain(currentDay.format(DateTime.toDateUtc(DateTime.makeUnsafe(current))))
  expect(currentLabel).not.toContain("2026")
  expect(previousLabel).toContain(previousDay.format(DateTime.toDateUtc(DateTime.makeUnsafe(previous))))
  expect(format(Result.getOrThrow(read(current)))).toBe(currentLabel)
  expect(format(Result.getOrThrow(read(previous)))).toBe(previousLabel)
  expect(format("unreadable date")).toBe("unreadable date")
})
