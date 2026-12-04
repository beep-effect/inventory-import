import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { EveryTypeRow, everyTypeRows, everyTypeTable } from "../EveryType.data.tsx"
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
import { todayOf } from "./DayOnInstant.rules.ts"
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

const sameMembers = (listed: ReadonlyArray<string>, expected: ReadonlyArray<string>) =>
  expect(A.sort(A.dedupe(listed), Str.Order)).toEqual(A.sort(A.dedupe(expected), Str.Order))

const withheld: Readonly<Record<string, Readonly<Record<string, string>>>> = withheldKinds
const withheldOf = (type: PropertyTypeKind): ReadonlyArray<string> => O.match(R.get(withheld, type), { onNone: () => [], onSome: R.keys })

// One row a data type, read from the policy: the kinds of rule its row admits less those withheld (each named with
// why in `withheldKinds`), every number format and every preset it admits. Nothing here restates the policy.
const matrix: ReadonlyArray<PropertyTypeKind> = R.keys(allowedFormats)
describe("each data type's format choices on the Every type table", () => {
  it("has one row for each of the thirteen data types, and a column of each", () => {
    expect(matrix.length).toBe(13)
    expect(A.dedupe(A.map(columns, (column) => column.property.definition.dataType.type)).length).toBe(13)
  })

  it.each(matrix)("%s lists every kind, number format and preset its policy row admits, and nothing else", (type) => {
    const listed = choicesOf(type)
    const kinds: ReadonlyArray<string> = allowedFormats[type]
    sameMembers(
      A.map(listed, (found) => found.rule.type),
      A.filter(kinds, (kind) => !A.contains(withheldOf(type), kind))
    )
    sameMembers(A.getSomes(A.map(listed, numberKind)), allowedNumberFormats[type])
    sameMembers(A.getSomes(A.map(listed, presetOf)), allowedDatetimePresets[type])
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

// Two choices of one column that read the same for every value are one choice listed twice: "ISO 8601" and "ISO 8601,
// in Asia/Tokyo" read the same instant in UTC whatever the zone. The fixture's rows, and one more at the moment the
// test runs, since "Relative to now" reads a day near today differently from the day written out.
describe("each column's format choices on the Every type table", () => {
  const fixture = Result.getOrElse(everyTypeRows, () => [])
  const now = DateTime.nowUnsafe()
  const rows = A.appendAll(
    fixture,
    A.filterMap(A.take(fixture, 1), (first) =>
      Result.flatMap(S.encodeResult(EveryTypeRow)(first), (encoded) =>
        S.decodeResult(EveryTypeRow)({ ...encoded, day: todayOf(now), instant: DateTime.formatIso(now) })
      )
    )
  )

  it.each(A.map(columns, (column) => [column.property.name, column] as const))(
    "%s lists no two choices that read the same for every row",
    (_, column) => {
      const readings = A.map(column.formats, (found) => ({
        id: found.id,
        read: A.join(
          A.map(rows, (row) => O.getOrElse(column.previewAs(row, found.rule), () => "")),
          "\u001f"
        )
      }))
      const twins = A.flatMap(readings, (one, at) =>
        A.filterMap(A.drop(readings, at + 1), (other) =>
          other.read === one.read ? Result.succeed(`${one.id} = ${other.id}`) : Result.failVoid
        )
      )
      expect(twins).toEqual([])
    }
  )
})
