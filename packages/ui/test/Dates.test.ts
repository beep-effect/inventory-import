import { day, whenShort } from "@inventory/ui/Dates"
import * as DateTime from "effect/DateTime"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import { afterEach, expect, it, vi } from "vitest"

afterEach(() => vi.useRealTimers())

it.each([day, whenShort])("%s shows the year only for a date outside the current local year", (format) => {
  vi.useFakeTimers()
  const localZone = DateTime.zoneMakeLocal()
  const local = (parts: DateTime.DateTime.Input) =>
    DateTime.makeZonedUnsafe(parts, { timeZone: localZone, adjustForTimeZone: true })
  vi.setSystemTime(DateTime.toDateUtc(local({ year: 2026, month: 1, day: 1, hour: 1 })))
  const current = local({ year: 2026, month: 1, day: 1, minute: 15 })
  const previous = local({ year: 2025, month: 12, day: 31, hour: 23, minute: 45 })
  const read = S.decodeResult(S.DateTimeUtcFromString)
  const year = new Intl.DateTimeFormat(undefined, { year: "numeric" })
  expect(format(Result.getOrThrow(read(DateTime.formatIso(current))))).not.toContain(
    year.format(DateTime.toDateUtc(current))
  )
  expect(format(Result.getOrThrow(read(DateTime.formatIso(previous))))).toContain(
    year.format(DateTime.toDateUtc(previous))
  )
  expect(format("unreadable date")).toBe("unreadable date")
})
