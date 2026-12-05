import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as R from "effect/Record"
import * as TestSchema from "effect/testing/TestSchema"

import {
  BooleanType,
  DateType,
  DecimalType,
  IntegerType,
  StringType,
  TimestampType
} from "@beep/table-schema/DataType.model"
import type { PropertyTypeKind } from "@beep/table-schema/DataType.values"
import { PropertyApiName } from "@beep/table-schema/Identifier.model"
import { PropertyDefinition } from "@beep/table-schema/Property.model"
import {
  DatetimeFormat,
  DatetimeTimezone,
  NumberFormat,
  NumberValueFormat,
  PropertyOrConstant,
  TimestampValueFormat,
  ValueFormat
} from "@beep/table-schema/ValueFormat.model"
import {
  FormatNotAllowed,
  FormatViolation,
  NumberFormatNotAllowed,
  PresetNotAllowed,
  SiblingMissing,
  SiblingNotText,
  allowedDatetimePresets,
  allowedFormats,
  allowedNumberFormats,
  checkFormat
} from "@beep/table-schema/ValueFormat.policy"
import { DatetimePreset } from "@beep/table-schema/ValueFormat.values"

const quantity = PropertyApiName.make("quantityOnHand")
const uom = PropertyApiName.make("uom")
const count = PropertyApiName.make("count")

const properties = {
  [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
  [uom]: PropertyDefinition.make({ dataType: StringType.make({}) }),
  [count]: PropertyDefinition.make({ dataType: IntegerType.make({}) })
}

const inUnit = (unit: PropertyApiName) =>
  NumberValueFormat.make({
    format: NumberFormat.cases.CustomUnit.make({
      unit: PropertyOrConstant.cases.PropertyType.make({ propertyApiName: unit })
    })
  })

const everyNumber = [
  "Standard",
  "FixedValues",
  "Currency",
  "StandardUnit",
  "CustomUnit",
  "Affix",
  "Duration",
  "Scale",
  "Ratio"
] as const
const fractional = A.filter(everyNumber, (kind) => kind !== "FixedValues")
const dayPresets = ["DateFormatDate", "DateFormatYearAndMonth", "DateFormatRelativeToNow"] as const

// One row a data type: the kinds of rule, the number formats and the presets it admits.
const matrix: ReadonlyArray<
  readonly [PropertyTypeKind, ReadonlyArray<string>, ReadonlyArray<string>, ReadonlyArray<string>]
> = [
  ["Boolean", ["Boolean"], [], []],
  ["Byte", ["Number"], everyNumber, []],
  ["Short", ["Number"], everyNumber, []],
  ["Integer", ["Number"], everyNumber, []],
  ["Long", ["Number"], everyNumber, []],
  ["Float", ["Number"], fractional, []],
  ["Double", ["Number"], fractional, []],
  ["Decimal", ["Number"], fractional, []],
  ["String", ["KnownType"], [], []],
  ["Date", ["Date"], [], dayPresets],
  ["Timestamp", ["Timestamp"], [], DatetimePreset.literals],
  ["Array", [], [], []],
  ["Struct", [], [], []]
]

describe("the formats policy", () => {
  it("names all thirteen data types", () => {
    expect(A.map(matrix, ([type]) => type)).toEqual(R.keys(allowedFormats))
  })

  it.each(matrix)("%s admits its rules, number formats and presets", (type, kinds, numbers, presets) => {
    expect(allowedFormats[type]).toEqual(kinds)
    expect(allowedNumberFormats[type]).toEqual(numbers)
    expect(allowedDatetimePresets[type]).toEqual(presets)
  })

  it("passes a unit read from a text sibling", () => {
    expect(checkFormat(inUnit(uom), { name: quantity, type: IntegerType.make({}) }, properties)).toEqual([])
  })

  it("refuses a sibling that is missing or not text, naming both fields", () => {
    const missing = PropertyApiName.make("unit")
    expect(checkFormat(inUnit(missing), { name: quantity, type: IntegerType.make({}) }, properties)).toEqual([
      SiblingMissing.make({ property: quantity, sibling: missing })
    ])
    expect(checkFormat(inUnit(count), { name: quantity, type: IntegerType.make({}) }, properties)).toEqual([
      SiblingNotText.make({ property: quantity, sibling: count, siblingType: "Integer" })
    ])
  })

  it("refuses a rule, a number format and a preset the type does not admit", () => {
    const words = ValueFormat.cases.Boolean.make({ valueIfTrue: "On", valueIfFalse: "Off" })
    expect(checkFormat(words, { name: quantity, type: IntegerType.make({}) }, properties)).toEqual([
      FormatNotAllowed.make({ property: quantity, kind: "Boolean", propertyType: "Integer", allowed: ["Number"] })
    ])
    const labels = NumberValueFormat.make({ format: NumberFormat.cases.FixedValues.make({ values: { "1": "One" } }) })
    expect(checkFormat(labels, { name: quantity, type: DecimalType.make({}) }, properties)).toEqual([
      NumberFormatNotAllowed.make({
        property: quantity,
        format: "FixedValues",
        propertyType: "Decimal",
        allowed: allowedNumberFormats.Decimal
      })
    ])
    const time = ValueFormat.cases.Date.make({
      format: DatetimeFormat.cases.LocalizedFormat.make({ preset: "DateFormatTime" })
    })
    expect(checkFormat(time, { name: quantity, type: DateType.make({}) }, properties)).toEqual([
      PresetNotAllowed.make({ property: quantity, preset: "DateFormatTime", propertyType: "Date", allowed: dayPresets })
    ])
    expect(checkFormat(time, { name: quantity, type: BooleanType.make({}) }, properties)).toEqual([
      FormatNotAllowed.make({ property: quantity, kind: "Date", propertyType: "Boolean", allowed: ["Boolean"] })
    ])
  })

  it("reads an instant's fixed zone from its sibling", () => {
    const zoned = TimestampValueFormat.make({
      format: DatetimeFormat.cases.LocalizedFormat.make({ preset: "DateFormatTime" }),
      displayTimezone: DatetimeTimezone.cases.Static.make({
        zoneId: PropertyOrConstant.cases.PropertyType.make({ propertyApiName: count })
      })
    })
    expect(checkFormat(zoned, { name: quantity, type: TimestampType.make({}) }, properties)).toEqual([
      SiblingNotText.make({ property: quantity, sibling: count, siblingType: "Integer" })
    ])
  })

  it.effect("encodes and decodes a violation back to itself", () =>
    new TestSchema.Asserts(FormatViolation).verifyRoundTripEffect({ runs: 50 })
  )
})
