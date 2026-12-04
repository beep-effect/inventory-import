import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { everyTypeTable } from "../EveryType.data.tsx"
import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { DoubleType, FloatType, IntegerType, StringType } from "../core/DataType/index.ts"
import { PropertyDefinition } from "../core/Property/Property.model.ts"
import {
  allowedDatetimePresets,
  allowedFormats,
  allowedNumberFormats,
  NumberFormatKind,
  PropertyOrConstant
} from "../core/ValueFormat/index.ts"
import type { FormatChoice } from "./FormatChoice.ts"
import { FormatParameters } from "./FormatChoice.ts"
import { formatChoicesFor, withheldKinds } from "./FormatChoice.rules.ts"

const columns = Result.match(everyTypeTable, { onFailure: () => [], onSuccess: (table) => table.columns })

const choicesOf = (type: PropertyTypeKind): ReadonlyArray<FormatChoice> =>
  O.getOrElse(
    O.map(
      A.findFirst(columns, (column) => column.property.definition.dataType.type === type),
      (column) => column.formats
    ),
    () => []
  )

const numberKind = (found: FormatChoice): O.Option<string> =>
  found.rule.type === "Number" ? O.some(found.rule.format.type) : O.none()
const presetOf = (found: FormatChoice): O.Option<string> =>
  (found.rule.type === "Date" || found.rule.type === "Timestamp") && found.rule.format.type === "LocalizedFormat"
    ? O.some(found.rule.format.preset)
    : O.none()

const numbers = [
  "Number.Standard",
  "Number.Scale.Thousands",
  "Number.Scale.Millions",
  "Number.Scale.Billions",
  "Number.Ratio.Percentage",
  "Number.Ratio.PerMille",
  "Number.Ratio.BasisPoints"
]
const instantIds = A.flatMap(
  [
    "DateFormatRelativeToNow",
    "DateFormatDate",
    "DateFormatYearAndMonth",
    "DateFormatDateTime",
    "DateFormatDateTimeShort",
    "DateFormatTime",
    "DateFormatIsoInstant",
    "Pattern.yyyy-MM-dd HH:mm"
  ],
  (id) => [`Timestamp.${id}`, `Timestamp.${id}.Zone`]
)

// One row a data type: the "Every type" column of it and the ids its Format menu lists, with the parameters its
// table declares (EveryType.data.tsx); a type that lists none says why.
const matrix: ReadonlyArray<readonly [PropertyTypeKind, ReadonlyArray<string>]> = [
  ["Boolean", ["Boolean.Words"]],
  ["Byte", [...numbers, "Number.FixedValues"]],
  ["Short", [...numbers, "Number.Affix"]],
  ["Integer", [...numbers, "Number.CustomUnit"]],
  ["Long", [...numbers, "Number.Duration.HumanReadable", "Number.Duration.Timecode"]],
  ["Float", numbers],
  ["Double", [...numbers, "Number.StandardUnit"]],
  ["Decimal", [...numbers, "Number.Currency", "Number.Currency.Compact"]],
  ["String", []],
  [
    "Date",
    ["Date.DateFormatDate", "Date.DateFormatYearAndMonth", "Date.DateFormatRelativeToNow", "Date.Pattern.dd/MM/yyyy"]
  ],
  ["Timestamp", instantIds],
  ["Array", []],
  ["Struct", []]
]

describe("each data type's format choices on the Every type table", () => {
  it("has one row for each of the thirteen data types, and a column of each", () => {
    expect(A.map(matrix, ([type]) => type)).toEqual(R.keys(allowedFormats))
    expect(A.dedupe(A.map(columns, (column) => column.property.definition.dataType.type)).length).toBe(13)
  })

  it.each(matrix)("%s lists its choices, each of a kind, number format and preset its policy row admits", (type, ids) => {
    const listed = choicesOf(type)
    expect(A.map(listed, (found) => found.id)).toEqual(ids)
    expect(A.every(listed, (found) => A.contains(allowedFormats[type], found.rule.type))).toBe(true)
    expect(
      A.every(A.getSomes(A.map(listed, numberKind)), (kind) => A.some(allowedNumberFormats[type], (allowed) => allowed === kind))
    ).toBe(true)
    expect(
      A.every(A.getSomes(A.map(listed, presetOf)), (preset) => A.some(allowedDatetimePresets[type], (allowed) => allowed === preset))
    ).toBe(true)
  })

  it("reaches every number format, every preset and every rule kind but the one withheld, with why", () => {
    const all = A.flatMap(columns, (column) => column.formats)
    expect(A.dedupe(A.getSomes(A.map(all, numberKind))).length).toBe(NumberFormatKind.literals.length)
    expect(A.dedupe(A.getSomes(A.map(all, presetOf))).length).toBe(7)
    expect(A.dedupe(A.map(all, (found) => found.rule.type))).toEqual(["Boolean", "Number", "Date", "Timestamp"])
    expect(withheldKinds.String.KnownType).toBe("no lookup of a platform identifier exists here")
  })

  it("never lists a rule its type refuses, nor one whose sibling is missing or not text, whatever is declared", () => {
    const quantity = PropertyApiName.make("quantity")
    const count = PropertyApiName.make("count")
    const properties = {
      [quantity]: PropertyDefinition.make({ dataType: FloatType.make({}) }),
      [count]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
      [PropertyApiName.make("name")]: PropertyDefinition.make({ dataType: StringType.make({}) })
    }
    const lookup = (name: string) =>
      O.some(PropertyOrConstant.cases.PropertyType.make({ propertyApiName: PropertyApiName.make(name) }))
    const declared = FormatParameters.make({ labels: O.some({ "1": "One" }), unit: lookup("count"), currency: lookup("absent") })
    const offered = formatChoicesFor(
      { name: quantity, definition: PropertyDefinition.make({ dataType: DoubleType.make({}) }) },
      declared,
      properties
    )
    expect(A.map(offered, (found) => found.id)).toEqual(numbers)
  })
})
