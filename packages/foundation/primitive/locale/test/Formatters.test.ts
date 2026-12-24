/**
 * What a reader's formatters write in English, Spanish and Spanish as written in Mexico: counts, money from exact
 * digits, days and moments in the reader's zone, lists, plural categories and the order of words.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import * as Formatters from "@beep/locale/Formatters"
import type { LocaleTag } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"

const mexicoCity = DateTime.zoneMakeNamedUnsafe("America/Mexico_City")
const formattersOf = (tag: LocaleTag): Formatters.Formatters => Formatters.make(Reader.make({ tag, zone: mexicoCity }))
const en = formattersOf("en")
const es = formattersOf("es")
const esMX = formattersOf("es-MX")
const at = DateTime.makeUnsafe("2026-03-04T12:00:00Z")
const amount = BigDecimal.make(123450n, 2)

describe("Formatters.count", () => {
  it("groups as each language does, and es and es-MX differ", () => {
    expect([en.count(1234), es.count(1234), esMX.count(1234), es.count(12345)]).toEqual([
      "1,234",
      "1234",
      "1,234",
      "12.345"
    ])
  })

  it("writes a fraction with its digits, so a count that is not whole is seen", () => {
    expect([en.count(21.5), es.count(21.5), en.count(-0.4), en.count(-0)]).toEqual(["21.5", "21,5", "-0.4", "0"])
  })
})

describe("Formatters.money", () => {
  it("writes whole cents in each language, and es and es-MX differ", () => {
    expect([en.money(amount, "USD"), es.money(amount, "USD"), esMX.money(amount, "USD")]).toEqual([
      "$1,234.50",
      "1234,50 US$",
      "USD 1,234.50"
    ])
  })

  it("keeps every digit the amount holds, and rounds nothing through a float", () => {
    expect([en.money(BigDecimal.make(10125n, 4), "USD"), en.money(BigDecimal.make(1005n, 3), "USD")]).toEqual([
      "$1.0125",
      "$1.005"
    ])
  })

  it("keeps every digit past twenty places", () => {
    expect(en.money(BigDecimal.make(1234567890123456789012345n, 25), "USD")).toBe("$0.1234567890123456789012345")
  })

  it("works in a pipe", () => {
    expect(pipe(amount, en.money("USD"))).toBe("$1,234.50")
  })
})

describe("Formatters.day and Formatters.moment", () => {
  it("write the day in the reader's zone", () => {
    expect([en.day(at), es.day(at)]).toEqual(["Mar 4, 2026", "4 mar 2026"])
  })

  it("write the day and time in the reader's zone", () => {
    expect([en.moment(at), esMX.moment(at)]).toEqual(["Mar 4, 2026, 6:00 AM", "4 mar 2026, 6:00 a.m."])
  })
})

describe("Formatters.list, pluralCategory, order and sortOrder", () => {
  it("joins a list as each language does", () => {
    expect([en.list(["a", "b", "c"]), es.list(["a", "b", "c"])]).toEqual(["a, b, and c", "a, b y c"])
  })

  it("names the plural category each language puts a number in", () => {
    expect([
      [en.pluralCategory(1), en.pluralCategory(2), en.pluralCategory(1e6)],
      [es.pluralCategory(1), es.pluralCategory(2), es.pluralCategory(1e6)]
    ]).toEqual([
      ["one", "other", "other"],
      ["one", "other", "many"]
    ])
  })

  it("sorts words in the language's order", () => {
    expect(A.sort(["zeta", "Árbol", "abeja"], es.order)).toEqual(["abeja", "Árbol", "zeta"])
  })

  it("sorts names without case or accents, the digits in a name read as numbers", () => {
    expect(A.sort(["Item 10", "item 2", "Árbol", "abeja"], en.sortOrder)).toEqual([
      "abeja",
      "Árbol",
      "item 2",
      "Item 10"
    ])
    expect([en.sortOrder("árbol", "Arbol"), en.order("árbol", "Arbol")]).toEqual([0, 1])
  })
})
describe("Formatters.number", () => {
  const exactly = (digits: string) => BigDecimal.fromStringUnsafe(digits)
  const kilograms = Formatters.NumberOptions.make({
    style: Formatters.NumberStyle.cases.Unit.make({ unit: "kilogram" })
  })
  const euros = Formatters.NumberOptions.make({ style: Formatters.NumberStyle.cases.Currency.make({ code: "EUR" }) })
  const compact = Formatters.NumberOptions.make({ notation: O.some("Compact") })

  it("writes a unit, a currency and a compact number as each language does", () => {
    expect(
      A.map([en, es, esMX], (formatters) => [
        formatters.number(exactly("12.5"), kilograms),
        formatters.number(exactly("1234.5"), euros),
        formatters.number(exactly("1234"), compact)
      ])
    ).toEqual([
      [O.some("12.5 kg"), O.some("€1,234.50"), O.some("1.2K")],
      [O.some("12,5 kg"), O.some("1234,50\u00a0€"), O.some("1,2\u00a0mil")],
      [O.some("12.5 kg"), O.some("EUR\u00a01,234.50"), O.some("1.2\u00a0k")]
    ])
  })

  it("writes a percent and leaves digits ungrouped when told to", () => {
    const percent = Formatters.NumberOptions.make({ style: Formatters.NumberStyle.cases.Percent.make({}) })
    const ungrouped = Formatters.NumberOptions.make({ grouping: O.some(false) })
    expect([en.number(exactly("0.125"), percent), en.number(exactly("12345"), ungrouped)]).toEqual([
      O.some("13%"),
      O.some("12345")
    ])
  })

  it("keeps every digit past twenty places, as money does", () => {
    const all = Formatters.NumberOptions.make({ maximumFractionDigits: O.some(100) })
    expect(en.number(exactly("0.1234567890123456789012345"), all)).toEqual(O.some("0.1234567890123456789012345"))
  })

  it("answers none for a unit or a currency the engine does not know", () => {
    const boxes = Formatters.NumberOptions.make({ style: Formatters.NumberStyle.cases.Unit.make({ unit: "box" }) })
    const nothing = Formatters.NumberOptions.make({ style: Formatters.NumberStyle.cases.Currency.make({ code: "12" }) })
    expect([O.isNone(en.number(exactly("3"), boxes)), O.isNone(en.number(exactly("3"), nothing))]).toEqual([true, true])
  })
})

describe("Formatters.dateIn and Formatters.relative", () => {
  const evening = DateTime.makeUnsafe("2024-01-04T20:00:00Z")
  const tokyo = DateTime.zoneMakeNamedUnsafe("Asia/Tokyo")
  const utc = DateTime.zoneMakeNamedUnsafe("UTC")

  it("writes an instant's date in the zone it is given, whatever the reader's", () => {
    expect(
      A.map([en, es, esMX], (formatters) => [
        formatters.dateIn(evening, tokyo, "Day"),
        formatters.dateIn(evening, utc, "YearAndMonth")
      ])
    ).toEqual([
      ["Fri, Jan 5, 2024", "January 2024"],
      ["vie, 5 ene 2024", "enero de 2024"],
      ["vie, 5 de ene de 2024", "enero de 2024"]
    ])
  })

  it("writes a day without its year, and a time on a 24-hour clock", () => {
    const midnight = DateTime.makeUnsafe("2026-01-02T00:07:00Z")
    expect(
      A.map([en, es], (formatters) => [
        formatters.dateIn(midnight, utc, "MonthAndDay"),
        formatters.dateIn(midnight, utc, "HourAndMinute"),
        formatters.dateIn(evening, utc, "HourAndMinute")
      ])
    ).toEqual([
      ["January 2", "00:07", "20:00"],
      ["2 de enero", "00:07", "20:00"]
    ])
  })

  it("says a time from now as each language does", () => {
    expect(A.map([en, es], (formatters) => [formatters.relative(2, "Hour"), formatters.relative(-1, "Day")])).toEqual([
      ["in 2 hours", "yesterday"],
      ["dentro de 2 horas", "ayer"]
    ])
  })
})

describe("Formatters.numberFormatter", () => {
  it("reuses one formatter for native numbers, large integers and exact decimal text", () => {
    const format = Formatters.numberFormatter(Formatters.englishUnitedStates, {
      useGrouping: false,
      maximumFractionDigits: 20
    })
    expect([format(1.25), format(9007199254740993n), format("9007199254740993.125")]).toEqual([
      "1.25",
      "9007199254740993",
      "9007199254740993.125"
    ])
  })

  it("uses the runtime default language when the reader has no language tag", () => {
    const format = Formatters.numberFormatter({ useGrouping: false })(undefined)
    expect(format(1234.5)).toBe(new Intl.NumberFormat(undefined, { useGrouping: false }).format(1234.5))
  })
})

describe("Formatters.forLanguageTag", () => {
  const table = Formatters.forLanguageTag(Formatters.englishUnitedStates)
  const millis = DateTime.toEpochMillis(at)

  it("formats exact decimal text with the column's unit options", () => {
    expect(
      table.number("9007199254740993.125", {
        useGrouping: false,
        style: "unit",
        unit: "meter"
      })
    ).toEqual(Result.succeed("9007199254740993.125 m"))
  })

  it("reads the column's requested zone when formatting text or returning date parts", () => {
    const options: Intl.DateTimeFormatOptions = {
      timeZone: mexicoCity.id,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }
    expect(table.dateTime(millis, options)).toEqual(Result.succeed("06:00"))
    expect(pipe(millis, table.dateTimeParts(options))).toEqual(
      Result.succeed([
        { type: "hour", value: "06" },
        { type: "literal", value: ":" },
        { type: "minute", value: "00" }
      ])
    )
  })
})
