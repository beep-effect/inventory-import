import { describe, expect, it, vi } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"
import * as Filter from "@beep/table-schema/FilterBehavior"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import { TableQuery } from "@beep/table-schema/TableQuery"

import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { interpret } from "@inventory/data-table/Interpret.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"

import { TablePreview } from "../../../../../packages/foundation/ui-system/data-table/test/TablePreview.fixture.ts"
import { $I } from "../../internal/identity.ts"
import { catalogDayOf, catalogValueTypes } from "../../kit/CatalogValueTypes.data.ts"
import { experimentKit } from "../../kit/ExperimentKit.data.ts"

// A row of the catalog's days under names no catalog field has: the day is found by IsoDate's identity, never by a name.
// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

class Delivery extends S.Opaque<Delivery, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.String,
    arrived: IsoDate,
    returned: S.OptionFromNullOr(IsoDate)
  }).pipe($I.annotate("Delivery", { description: "A delivery and the days the catalog reads" }))
) {}

const decodeDeliveries = (input: unknown) => Result.getOrThrow(S.decodeUnknownResult(S.Array(Delivery))(input))
const deliveries = decodeDeliveries([
  { code: "D-1", arrived: "2024-06-19", returned: null },
  { code: "D-2", arrived: "2024-06-18", returned: "2024-07-01" },
  { code: "D-3", arrived: "2024-06-20", returned: "2024-06-30" }
])

const first = O.getOrThrow(A.head(deliveries))

const metadata = Result.getOrThrow(
  Metadata.fromSchema(Delivery, catalogValueTypes, { primaryKey: "code", titleProperty: "code" })
)
const table = TablePreview.of(metadata, experimentKit).columns("code", "arrived", "returned")
const columnOf = (name: string) => O.getOrThrow(A.findFirst(table.columns, (column) => column.property.name === name))

const textOf = (element: React.ReactElement): string =>
  Str.replace(/<[^>]*>/g, "")(ReactDOMServer.renderToStaticMarkup(element))
const said = (drawn: Drawn): string =>
  Drawn.$match(drawn, {
    Blank: () => "Not set",
    Missing: () => "Missing",
    Mismatch: () => "Mismatch",
    Refused: ({ reason, text }) => `Refused ${reason} ${text}`,
    Shown: ({ element }) => textOf(element)
  })

const options = { locale: readerTags.english, search: [] }
const codesOf = (query: TableQuery) =>
  A.map(Result.getOrThrow(interpret(query, deliveries, metadata, options)).rows, (row) => row.code)
const byArrival = TableQuery.make({
  orderBy: [PropertyOrdering.make({ property: PropertyApiName.make("arrived"), direction: O.some("Asc") })]
})

// The reader's zone, set for the length of one reading: what a browser west or east of UTC would hold.
const inZone: {
  <Value>(read: () => Value): (zone: string) => Value
  <Value>(zone: string, read: () => Value): Value
} = dual(2, <Value>(zone: string, read: () => Value): Value =>
  Effect.runSync(
    Effect.acquireUseRelease(
      Effect.sync(() => vi.stubEnv("TZ", zone)),
      () => Effect.sync(read),
      () => Effect.sync(() => vi.unstubAllEnvs())
    )
  )
)

// What the table makes of the held days in the zone set: the instant's local clock, the values it reads, the cells it
// draws, an "is" filter on one day and the order by day.
const readIn = (zone: string) =>
  inZone(zone, () => {
    const held = first.arrived
    const local = DateTime.toDate(held)
    return {
      localClock: `${local.getDate()} ${local.getHours()}:00`,
      values: A.map(deliveries, (row) => O.getOrThrow(metadata.properties.arrived.value(row))),
      cells: A.map(deliveries, (row) => [
        said(columnOf("arrived").draw(row, reading)),
        said(columnOf("returned").draw(row, reading))
      ]),
      onTheNineteenth: codesOf(TableQuery.make({ where: O.some(Filter.eq("arrived", "2024-06-19")), orderBy: [] })),
      ordered: codesOf(byArrival)
    }
  })

const asWritten = {
  values: ["2024-06-19", "2024-06-18", "2024-06-20"],
  cells: [
    ["2024-06-19", "Not set"],
    ["2024-06-18", "2024-07-01"],
    ["2024-06-20", "2024-06-30"]
  ],
  onTheNineteenth: ["D-1"],
  ordered: ["D-2", "D-1", "D-3"]
}

describe("the catalog's day in the table", () => {
  it("finds a field of IsoDate by its identity, whatever the field is called, and reads it as a Date", () => {
    expect([
      metadata.properties.arrived.definition.dataType.type,
      metadata.properties.returned.definition.dataType.type
    ]).toEqual(["Date", "Date"])
    expect([
      metadata.properties.arrived.reads,
      metadata.properties.returned.reads,
      metadata.properties.code.reads
    ]).toEqual([true, true, false])
  })

  it("reads a day as written late in the evening west of UTC, where midnight UTC is 22:00 the day before", () => {
    expect(readIn("America/Noronha")).toEqual({ localClock: "18 22:00", ...asWritten })
  })

  it("reads a day as written early in the morning east of UTC, where midnight UTC is 03:00 on the day", () => {
    expect(readIn("Europe/Moscow")).toEqual({ localClock: "19 3:00", ...asWritten })
  })

  it("gives an override the instant the row holds, and the table's own cells the day", () => {
    const withOverride = TablePreview.of(metadata, experimentKit)
      .columns("arrived")
      .column("arrived", { cell: ({ value }) => `held ${DateTime.formatIso(value)}` })
    expect(A.map(deliveries, (row) => said(O.getOrThrow(A.head(withOverride.columns)).draw(row, reading)))).toEqual([
      "held 2024-06-19T00:00:00.000Z",
      "held 2024-06-18T00:00:00.000Z",
      "held 2024-06-20T00:00:00.000Z"
    ])
  })

  it("keeps an instant that is not midnight UTC as held, so its cell says Mismatch, never a day beside it", () => {
    const late = Struct.assign(first, { arrived: DateTime.makeUnsafe("2024-06-19T22:00:00.000Z") })
    const held = metadata.properties.arrived.value(late)
    assertSome(held, late.arrived)
    expect(held.value).toBe(late.arrived)
    expect(said(columnOf("arrived").draw(late, reading))).toBe("Mismatch")
    late.arrived.pipe(catalogDayOf, assertNone)
  })

  it("refuses, by its name, a field of instants that carries no day's identity", () => {
    class Stamped extends S.Opaque<Stamped, { readonly brand: unique symbol }>()(
      S.Struct({
        code: S.String,
        at: S.declare((input: unknown): input is DateTime.Utc => DateTime.isDateTime(input))
      }).pipe($I.annotate("Stamped", { description: "An unrecognized timestamp field" }))
    ) {}
    expect(
      Result.match(Metadata.fromSchema(Stamped, catalogValueTypes, { primaryKey: "code", titleProperty: "code" }), {
        onFailure: (refused) => A.map(refused, (field) => [field.path, field.reason._tag]),
        onSuccess: () => []
      })
    ).toEqual([[["at"], "UnknownDeclaration"]])
  })
})
