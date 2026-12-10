import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"
import type * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"
import { DoubleType, FloatType, IntegerType, StringType } from "@beep/table-schema/DataType"
import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import { FormatParameters } from "@beep/table-schema/FormatChoice"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyDefinition } from "@beep/table-schema/Property"
import { NumberFormat, PropertyOrConstant, ValueFormat } from "@beep/table-schema/ValueFormat"
import { allowedDatetimePresets, allowedFormats, allowedNumberFormats } from "@beep/table-schema/ValueFormatPolicy"
import { NumberFormatKind } from "@beep/table-schema/ValueFormatValues"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { todayOf } from "@inventory/data-table/DayOnInstant.rules"
import { withheldKinds } from "@inventory/data-table/FormatChoice.data"
import { everyDigitOptions, formatChoicesFor, keptInItsUnit } from "@inventory/data-table/FormatChoice.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"

import { itemsTable } from "../../DataTable.data.tsx"
import { EveryTypeRow, everyTypeRows, everyTypeTable } from "../../EveryType.data.tsx"
import { itemsDerived } from "../../ItemsDerived.data.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../../source/ScratchItems.layer.ts"
import { ItemSample } from "../../source/ScratchItems.query.ts"

const columns = Result.match(everyTypeTable, { onFailure: () => [], onSuccess: (table) => table.columns })

// What a column of a type reaches: Default's rule where its cell writes one ("Number" on a number column), then each
// choice its Format menu lists.
const reachedBy = (column: (typeof columns)[number]): ReadonlyArray<ValueFormat> =>
  A.appendAll(
    O.toArray(column.writes),
    A.map(column.formats, (found) => found.rule)
  )

const choicesOf = (type: PropertyTypeKind): ReadonlyArray<ValueFormat> =>
  A.findFirst(columns, (column) => column.property.definition.dataType.type === type).pipe(O.getOrThrow, reachedBy)

const numberKind = (rule: ValueFormat): O.Option<string> =>
  rule.type === "Number" ? O.some(rule.format.type) : O.none()
const presetOf = (rule: ValueFormat): O.Option<string> =>
  (rule.type === "Date" || rule.type === "Timestamp") && rule.format.type === "LocalizedFormat"
    ? O.some(rule.format.preset)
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

const sameMembers: {
  (expected: ReadonlyArray<string>): (listed: ReadonlyArray<string>) => void
  (listed: ReadonlyArray<string>, expected: ReadonlyArray<string>): void
} = dual(2, (listed: ReadonlyArray<string>, expected: ReadonlyArray<string>) =>
  expect(A.sort(A.dedupe(listed), Str.Order)).toEqual(A.sort(A.dedupe(expected), Str.Order))
)

const withheld: Readonly<Record<string, Readonly<Record<string, string>>>> = withheldKinds
const withheldOf = (type: PropertyTypeKind): ReadonlyArray<string> =>
  O.match(R.get(withheld, type), { onNone: () => [], onSome: R.keys })

// One row a data type, read from the policy: the kinds of rule its row admits less those withheld (each named with
// why in `withheldKinds`), every number format and every preset it admits. Nothing here restates the policy.
const matrix: ReadonlyArray<PropertyTypeKind> = R.keys(allowedFormats)
describe("each data type's format choices on the Every type table", () => {
  it("has one row for each of the thirteen data types, and a column of each", () => {
    expect(matrix.length).toBe(13)
    expect(A.dedupe(A.map(columns, (column) => column.property.definition.dataType.type)).length).toBe(13)
  })

  it.each(matrix)("%s reaches every kind, number format and preset its policy row admits, and nothing else", (type) => {
    const listed = choicesOf(type)
    const kinds: ReadonlyArray<string> = allowedFormats[type]
    sameMembers(
      A.map(listed, (rule) => rule.type),
      A.filter(kinds, (kind) => !A.contains(withheldOf(type), kind))
    )
    sameMembers(A.getSomes(A.map(listed, numberKind)), allowedNumberFormats[type])
    sameMembers(A.getSomes(A.map(listed, presetOf)), allowedDatetimePresets[type])
  })

  it("reaches every number format, every preset and every rule kind but the one withheld, with why", () => {
    const all = A.flatMap(columns, reachedBy)
    expect(A.dedupe(A.getSomes(A.map(all, numberKind))).length).toBe(NumberFormatKind.literals.length)
    expect(A.dedupe(A.getSomes(A.map(all, presetOf))).length).toBe(7)
    expect(A.dedupe(A.map(all, (rule) => rule.type))).toEqual(["Boolean", "Number", "Date", "Timestamp"])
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
    const declared = FormatParameters.make({
      labels: O.some({ "1": "One" }),
      unit: lookup("count"),
      currency: lookup("absent")
    })
    const offered = formatChoicesFor(
      { name: quantity, definition: PropertyDefinition.make({ dataType: DoubleType.make({}) }) },
      declared,
      properties
    )
    expect(A.map(offered, (found) => found.id)).toEqual(numbers)
  })

  // PF3: the relative choice is in the same place on a day and an instant, after every preset that writes the value out.
  it.each(["Date", "Timestamp"] as const)("%s lists Relative to today last among its presets", (type) => {
    const presets = A.getSomes(A.map(choicesOf(type), presetOf))
    const relative = A.findFirstIndex(presets, (preset) => preset === "DateFormatRelativeToNow")
    expect(
      O.map(relative, (at) => A.every(A.drop(presets, at), (preset) => preset === "DateFormatRelativeToNow"))
    ).toEqual(O.some(true))
  })
})

// A column whose format reads a unit from a sibling lists only the choices that keep that unit. A plain number
// column lists every rule its type admits.
describe("a column whose own format reads a unit lists only the choices that keep it", () => {
  const items = Result.getOrThrow(itemsTable).columns
  const idsOf: {
    (name: string): <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>) => O.Option<ReadonlyArray<string>>
    <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>, name: string): O.Option<ReadonlyArray<string>>
  } = dual(2, <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>, name: string) =>
    A.findFirst(columns, (column) => column.property.name === name).pipe(
      O.map((column) => A.map(column.formats, (found) => `${found.id}`))
    )
  )
  const ratios = ["Number.Ratio.Percentage", "Number.Ratio.PerMille", "Number.Ratio.BasisPoints"]

  it.each(["quantityOnHand", "reorderPoint"])("%s on Items lists Number, Thousands, Millions and Billions", (name) => {
    expect(idsOf(items, name)).toEqual(
      O.some(["Number.Standard", "Number.Scale.Thousands", "Number.Scale.Millions", "Number.Scale.Billions"])
    )
  })

  it.each(["byte", "short", "integer", "long", "float", "double", "decimal"])(
    "%s on Every type, which reads no unit of its own, still lists Percent, Per mille and Basis points",
    (name) => {
      expect(O.map(idsOf(columns, name), (ids) => A.filter(ids, (id) => A.contains(ratios, id)))).toEqual(
        O.some(ratios)
      )
    }
  )

  it("keeps every choice of a column whose own format reads no unit, and drops the ratios of one that does", () => {
    const quantity = PropertyApiName.make("quantity")
    const unit = PropertyApiName.make("unit")
    const properties = {
      [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
      [unit]: PropertyDefinition.make({ dataType: StringType.make({}) })
    }
    const fromUnit = PropertyOrConstant.cases.PropertyType.make({ propertyApiName: unit })
    const offered = formatChoicesFor(
      { name: quantity, definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }) },
      FormatParameters.make({ unit: O.some(fromUnit) }),
      properties
    )
    const ownUnit = ValueFormat.cases.Number.make({
      format: NumberFormat.cases.CustomUnit.make({ unit: fromUnit, baseFormatOptions: everyDigitOptions })
    })
    const kept = (own: O.Option<ValueFormat>) => A.map(keptInItsUnit(offered, own), (found) => `${found.id}`)
    expect(kept(O.none())).toEqual(A.map(offered, (found) => `${found.id}`))
    expect(kept(O.some(ownUnit))).toEqual([...A.take(numbers, 4), "Number.CustomUnit"])
  })
})

// Two choices of one column that read the same for every value are one choice listed twice: "ISO 8601" and "ISO 8601,
// in Asia/Tokyo" read the same instant in UTC whatever the zone; a choice that reads as Default does for every value
// ("Currency (USD)" on Unit cost, as its money cell writes it) is Default listed twice. Default reads as the column's cell
// does, its tags left out. Every reading is at `now`, in English, the moment the rows near today were made at.
const textOf = (element: React.ReactElement): string =>
  Str.replace(/<[^>]*>/g, "")(ReactDOMServer.renderToStaticMarkup(element))

const twinsOf: {
  <Row>(rows: ReadonlyArray<Row>): (column: ResolvedColumn<Row>) => ReadonlyArray<string>
  <Row>(column: ResolvedColumn<Row>, rows: ReadonlyArray<Row>): ReadonlyArray<string>
} = dual(2, <Row>(column: ResolvedColumn<Row>, rows: ReadonlyArray<Row>): ReadonlyArray<string> => {
  const readings = A.prepend(
    A.map(column.formats, (found) => ({
      id: `${found.id}`,
      read: A.map(rows, (row) => O.filter(column.previewAs(row, found.rule, reading), Str.isNonEmpty))
    })),
    {
      id: "Default",
      read: A.map(rows, (row) =>
        Drawn.$match(column.draw(row, reading), {
          Shown: ({ element }) => O.liftPredicate(textOf(element), Str.isNonEmpty),
          Blank: () => O.none(),
          Missing: () => O.none(),
          Mismatch: ({ expected }) => O.some(`MISMATCH ${expected}`),
          Refused: ({ text }) => O.some(`REFUSED ${text}`)
        })
      )
    }
  )
  return A.flatMap(readings, (one, at) =>
    A.filterMap(A.drop(readings, at + 1), (other) =>
      Eq.equals(other.read, one.read) ? Result.succeed(`${one.id} = ${other.id}`) : Result.failVoid
    )
  )
})

// The fixture's rows, and one more at the moment the test runs, since "Relative to today, within a day" reads a day
// near today differently from the day written out.
const now = Effect.runSync(DateTime.now)
const reading = readerSettings(now, readerTags.english)

// Two instants at a month's turn in Asia/Tokyo, the zone the Timestamp column offers: half an hour before it, and the
// moment of it. A reader in any zone but one at Tokyo's own offset reads one of them in another month than Tokyo does,
// so "Year and month" and "Year and month, in Asia/Tokyo" are told apart wherever the test runs. The fixture's days
// stop at the 27th, so without them the two read the same in UTC and in every zone east of it up to Tokyo.
const monthTurn = ["2024-01-31T14:30:00.000Z", "2024-01-31T15:00:00.000Z"]

describe("each column's format choices on the Every type table", () => {
  const fixture = Result.getOrThrow(everyTypeRows)
  it.effect.each(A.map(columns, (column) => [column.property.name, column] as const))(
    "%s lists no two choices, Default among them, that read the same for every row",
    Effect.fnUntraced(function* ([, column]): Effect.fn.Return<void, S.SchemaError> {
      const first = yield* A.head(fixture).pipe(O.getOrThrow, S.encodeEffect(EveryTypeRow))
      const today = yield* S.decodeEffect(EveryTypeRow)({
        ...first,
        day: todayOf(now),
        instant: DateTime.formatIso(now)
      })
      const turns = yield* Effect.forEach(monthTurn, (instant) => S.decodeEffect(EveryTypeRow)({ ...first, instant }), {
        concurrency: 1
      })
      expect(twinsOf(column, A.appendAll(A.append(fixture, today), turns))).toEqual([])
    })
  )
})

const storedRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }))
)

// The Items table over the messy sample's stored rows, and one more received, discontinued and added at the moment the
// test runs.
layer(scratchItemsLayer)("each column's format choices on the Items table", (it) => {
  const table = Result.getOrThrow(itemsTable)
  it.effect(
    "lists no two choices, Default among them, that read the same for every row of the messy sample",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | RpcClientError.RpcClientError,
      Internals | Scope.Scope
    > {
      const stored = yield* storedRows
      const today = yield* A.head(stored).pipe(O.getOrThrow, S.encodeEffect(StoredItem))
      const received = yield* S.decodeEffect(StoredItem)({
        ...today,
        firstReceivedOn: todayOf(now),
        stocking: { kind: "Discontinued", on: todayOf(now) },
        createdAt: DateTime.formatIso(now)
      })
      const rows = A.map(A.append(stored, received), itemsDerived.row)
      expect(
        R.fromEntries(A.map(table.columns, (column) => [column.property.name, twinsOf(column, rows)] as const))
      ).toEqual(R.fromEntries(A.map(table.columns, (column) => [column.property.name, []] as const)))
    })
  )
})
