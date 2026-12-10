import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { CalendarDay } from "@beep/schema/LocalDate"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { NumberFormat as NumberFormatType } from "@beep/table-schema/ValueFormat"
import {
  Affix,
  DatetimeFormat,
  DatetimeTimezone,
  DurationFormatStyle,
  NumberFormat,
  NumberFormatOptions,
  PropertyOrConstant,
  ValueFormat
} from "@beep/table-schema/ValueFormat"
import type { FormatContext, FormatInput as FormatInputType } from "@beep/table-schema/ValueFormatBehavior"
import { FormatInput, FormatRefused, formatValue, siblingText } from "@beep/table-schema/ValueFormatBehavior"

import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { formatMoney } from "@inventory/data-table/CellFormat.rules"

const uom = PropertyApiName.make("uom")
const zone = PropertyApiName.make("zone")

const contextWith: {
  (readerZone: string): (siblings: Readonly<Record<string, string>>) => FormatContext
  (siblings: Readonly<Record<string, string>>, readerZone: string): FormatContext
} = dual(2, (siblings: Readonly<Record<string, string>>, readerZone: string): FormatContext => ({
  formatters: Formatters.make(Reader.make({ tag: readerTags.english, zone: DateTime.zoneMakeNamedUnsafe(readerZone) })),
  now: DateTime.makeUnsafe("2024-01-04T10:00:00.000Z"),
  sibling: (name) => O.fromUndefinedOr(siblings[name])
}))

const context = contextWith({ uom: "BX", zone: "Asia/Tokyo", none: "" }, "UTC")

const number = (text: string): FormatInputType =>
  FormatInput.cases.Number.make({ value: BigDecimal.fromStringUnsafe(text) })
const asNumber = (format: NumberFormatType) => ValueFormat.cases.Number.make({ format })
const constant = (value: string) => PropertyOrConstant.cases.Constant.make({ value })
const lookup = (name: PropertyApiName) => PropertyOrConstant.cases.PropertyType.make({ propertyApiName: name })
const printedAt = (at: FormatContext) => {
  const print: {
    (rule: ValueFormat): (input: FormatInputType) => string
    (input: FormatInputType, rule: ValueFormat): string
  } = dual(2, (input: FormatInputType, rule: ValueFormat) =>
    Result.match(formatValue(input, rule, at), {
      onFailure: (refusal) => `refused ${refusal.reason} ${refusal.text}`,
      onSuccess: (text) => text
    })
  )
  return print
}
const printed = printedAt(context)

const day = (text: string): FormatInputType =>
  FormatInput.cases.Day.make({ value: O.getOrThrow(S.decodeOption(CalendarDay)(text)) })
const instant = (text: string): FormatInputType => FormatInput.cases.Instant.make({ value: DateTime.makeUnsafe(text) })
const onDay = (format: DatetimeFormat) => ValueFormat.cases.Date.make({ format })
const preset = (name: Parameters<typeof DatetimeFormat.cases.LocalizedFormat.make>[0]["preset"]) =>
  DatetimeFormat.cases.LocalizedFormat.make({ preset: name })
const onInstant: {
  (timezone: DatetimeTimezone): (format: DatetimeFormat) => ValueFormat
  (format: DatetimeFormat, timezone: DatetimeTimezone): ValueFormat
} = dual(2, (format: DatetimeFormat, timezone: DatetimeTimezone) =>
  ValueFormat.cases.Timestamp.make({ format, displayTimezone: timezone })
)
const user = DatetimeTimezone.cases.User.make({})

describe("printing a number", () => {
  it("writes a unit read from its sibling, and the number alone when the sibling is blank (PF1)", () => {
    const inUom = asNumber(NumberFormat.cases.CustomUnit.make({ unit: lookup(uom) }))
    expect(printed(number("3911"), inUom)).toBe("3,911 BX")
    expect(
      printed(
        number("3911"),
        asNumber(NumberFormat.cases.CustomUnit.make({ unit: lookup(PropertyApiName.make("none")) }))
      )
    ).toBe("3,911")
  })

  it("writes money from its digits, never through a float", () => {
    const dollars = asNumber(
      NumberFormat.cases.Currency.make({
        style: "Standard",
        currencyCode: constant("USD"),
        baseFormatOptions: NumberFormatOptions.make({
          minimumFractionDigits: O.some(2),
          maximumFractionDigits: O.some(4)
        })
      })
    )
    expect(printed(number("1.005"), dollars)).toBe("$1.005")
    expect(printed(number("4.58"), dollars)).toBe("$4.58")
    const bogus = asNumber(NumberFormat.cases.Currency.make({ style: "Standard", currencyCode: constant("US$") }))
    expect(printed(number("1"), bogus)).toBe("refused NotACurrencyCode US$")
  })

  it("moves the decimal point exactly for a scale and a ratio", () => {
    const thousands = asNumber(
      NumberFormat.cases.Scale.make({
        scaleType: "Thousands",
        baseFormatOptions: NumberFormatOptions.make({ maximumFractionDigits: O.some(1) })
      })
    )
    expect(printed(number("3911"), thousands)).toBe("3.9K")
    // A scale that would round a value that is not zero to 0 keeps two significant digits instead.
    const scaled = (scaleType: "Millions" | "Billions") =>
      asNumber(
        NumberFormat.cases.Scale.make({
          scaleType,
          baseFormatOptions: NumberFormatOptions.make({ maximumFractionDigits: O.some(1) })
        })
      )
    expect(printed(number("2455"), scaled("Millions"))).toBe("0.0025M")
    expect(printed(number("2455"), scaled("Billions"))).toBe("0.0000025B")
    expect(printed(number("0"), scaled("Millions"))).toBe("0M")
    expect(printed(number("48690"), thousands)).toBe("48.7K")
    expect(printed(number("0.125"), asNumber(NumberFormat.cases.Ratio.make({ ratioType: "Percentage" })))).toBe("12.5%")
    expect(printed(number("0.125"), asNumber(NumberFormat.cases.Ratio.make({ ratioType: "PerMille" })))).toBe("125‰")
    expect(printed(number("0.125"), asNumber(NumberFormat.cases.Ratio.make({ ratioType: "BasisPoints" })))).toBe(
      "1,250 bp"
    )
  })

  it("writes a duration by hand", () => {
    const duration: {
      (inputUnit: "Seconds" | "Milliseconds"): (formatStyle: DurationFormatStyle) => ValueFormat
      (formatStyle: DurationFormatStyle, inputUnit: "Seconds" | "Milliseconds"): ValueFormat
    } = dual(2, (formatStyle: DurationFormatStyle, inputUnit: "Seconds" | "Milliseconds") =>
      asNumber(NumberFormat.cases.Duration.make({ formatStyle, inputUnit }))
    )
    expect(printed(number("3661"), duration(DurationFormatStyle.cases.HumanReadable.make({}), "Seconds"))).toBe(
      "1h 1m 1s"
    )
    expect(
      printed(
        number("3661"),
        duration(DurationFormatStyle.cases.HumanReadable.make({ showFullUnits: O.some(true) }), "Seconds")
      )
    ).toBe("1 hour 1 minute 1 second")
    expect(printed(number("3661"), duration(DurationFormatStyle.cases.Timecode.make({}), "Seconds"))).toBe("01:01:01")
    expect(
      printed(number("90061000"), duration(DurationFormatStyle.cases.HumanReadable.make({}), "Milliseconds"))
    ).toBe("1d 1h 1m 1s")
    expect(printed(number("0"), duration(DurationFormatStyle.cases.HumanReadable.make({}), "Seconds"))).toBe("0s")
  })

  it("labels a whole number, and refuses a fraction or a number with no label", () => {
    const labels = asNumber(NumberFormat.cases.FixedValues.make({ values: { "1": "First", "2": "Second" } }))
    expect(printed(number("2"), labels)).toBe("Second")
    expect(printed(number("3"), labels)).toBe("refused NoLabel 3")
    expect(printed(number("1.5"), labels)).toBe("refused NotAnInteger 1.5")
  })

  it("writes a standard unit, an affix and a negative in parentheses", () => {
    expect(printed(number("12"), asNumber(NumberFormat.cases.StandardUnit.make({ unit: constant("kilogram") })))).toBe(
      "12 kg"
    )
    expect(printed(number("12"), asNumber(NumberFormat.cases.StandardUnit.make({ unit: constant("crate") })))).toBe(
      "refused NotAUnit crate"
    )
    const hash = asNumber(NumberFormat.cases.Affix.make({ decoration: Affix.make({ prefix: O.some(constant("#")) }) }))
    expect(printed(number("3911"), hash)).toBe("#3,911")
    const parenthesis = asNumber(
      NumberFormat.cases.Standard.make({
        baseFormatOptions: NumberFormatOptions.make({ convertNegativeToParenthesis: O.some(true) })
      })
    )
    expect(printed(number("-5"), parenthesis)).toBe("(5)")
  })

  it.prop("a currency of a unit cost reads as the money cell", [Arbitrary.schema(UnitCost)], ([cost]) => {
    const dollars = asNumber(
      NumberFormat.cases.Currency.make({
        style: "Standard",
        currencyCode: constant("USD"),
        baseFormatOptions: NumberFormatOptions.make({
          minimumFractionDigits: O.some(2),
          maximumFractionDigits: O.some(4)
        })
      })
    )
    expect(printed(FormatInput.cases.Number.make({ value: cost }), dollars)).toBe(formatMoney(cost, English.formatters))
  })
})

describe("printing a day and an instant", () => {
  it("prints a day from its own parts, the same in every zone", () => {
    const date = onDay(preset("DateFormatDate"))
    expect(printedAt(contextWith({}, "Pacific/Kiritimati"))(day("2024-01-03"), date)).toBe("Wed, Jan 3, 2024")
    expect(printedAt(contextWith({}, "America/Adak"))(day("2024-01-03"), date)).toBe("Wed, Jan 3, 2024")
    expect(printed(day("2024-01-03"), onDay(preset("DateFormatYearAndMonth")))).toBe("January 2024")
    expect(printed(day("2024-01-03"), onDay(DatetimeFormat.cases.StringFormat.make({ pattern: "dd/MM/yyyy" })))).toBe(
      "03/01/2024"
    )
  })

  it("says a day within one of today relatively, and a further one written out", () => {
    const relative = onDay(preset("DateFormatRelativeToNow"))
    expect(printed(day("2024-01-03"), relative)).toBe("yesterday")
    expect(printed(day("2024-01-04"), relative)).toBe("today")
    expect(printed(day("2023-12-25"), relative)).toBe("Mon, Dec 25, 2023")
  })

  it("prints an instant in the reader's zone or in the zone its sibling names", () => {
    const at = instant("2024-02-01T19:30:00.000Z")
    expect(printed(at, onInstant(preset("DateFormatDateTimeShort"), user))).toBe("Feb 1, 2024, 7:30 PM")
    const tokyo = DatetimeTimezone.cases.Static.make({ zoneId: lookup(zone) })
    expect(printed(at, onInstant(preset("DateFormatTime"), tokyo))).toBe("4:30:00 AM")
    expect(printed(at, onInstant(preset("DateFormatIsoInstant"), user))).toBe("2024-02-01T19:30:00.000Z")
    expect(printed(at, onInstant(DatetimeFormat.cases.StringFormat.make({ pattern: "yyyy-MM-dd HH:mm" }), tokyo))).toBe(
      "2024-02-02 04:30"
    )
    const nowhere = DatetimeTimezone.cases.Static.make({ zoneId: constant("Mars/Olympus") })
    expect(printed(at, onInstant(preset("DateFormatTime"), nowhere))).toBe("refused NotAZone Mars/Olympus")
    expect(printed(instant("2024-01-04T09:55:00.000Z"), onInstant(preset("DateFormatRelativeToNow"), user))).toBe(
      "5 minutes ago"
    )
  })
})

describe("printing what else a rule meets", () => {
  it("prints a yes or no in the rule's words, refuses a known type and a value of another kind", () => {
    const words = ValueFormat.cases.Boolean.make({ valueIfTrue: "On", valueIfFalse: "Off" })
    expect(printed(FormatInput.cases.Flag.make({ value: true }), words)).toBe("On")
    expect(
      printed(
        FormatInput.cases.Text.make({ value: "ri.x" }),
        ValueFormat.cases.KnownType.make({ knownType: "ResourceRid" })
      )
    ).toBe("refused NoLookup ri.x")
    expect(printed(day("2024-01-03"), words)).toBe("refused NotItsValue 2024-01-03")
  })

  it("reads a constant or a sibling's text, and none for a blank sibling", () => {
    expect(siblingText(constant("USD"), context)).toEqual(O.some("USD"))
    expect(siblingText(lookup(uom), context)).toEqual(O.some("BX"))
    expect(siblingText(lookup(PropertyApiName.make("none")), context)).toEqual(O.none())
  })

  it.effect("encodes and decodes a refusal and an input back to themselves", () =>
    new TestSchema.Asserts(FormatRefused).verifyRoundTripEffect({ runs: 50 })
  )
})
