/**
 * Relative date ranges: the days each quick choice covers on days that turn a month, a leap day and a year, and the
 * messy sample's stored rows kept within a range by the held source with today fixed on the test clock, against the
 * rule 9 oracle (Python over the same stored rows, the days counted as written); and the range kept in the address,
 * never its days.
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import type { Internals } from "@alchemy.run/domain/Model"

import { readerTags } from "@beep/locale/LocaleTag"
import { Facet, FacetRequest } from "@beep/table-schema/Facet"
import * as Filter from "@beep/table-schema/FilterBehavior"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { QueryRefused } from "@beep/table-schema/QueryRefused"
import type { RelativeRange } from "@beep/table-schema/RelativeRange"
import { TableQuery } from "@beep/table-schema/TableQuery"
import { SummaryRequest } from "@beep/table-schema/Totals"

import { addCondition, setDays, setJoin, setWithin, withinChosen } from "@inventory/data-table/QueryEdit.rules"
import { daysOf } from "@inventory/data-table/RelativeRange.rules"
import { readQuery, writeQuery } from "@inventory/data-table/TableAddress.rules"
import { TableSource } from "@inventory/data-table/TableSource.rules"

import { itemsMetadata, itemsSearch, itemsTable, readableItemCodes } from "../DataTable.data.tsx"
import { itemsDerived } from "../ItemsDerived.data.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../source/ScratchItems.layer.ts"
import { ItemSample } from "../source/ScratchItems.query.ts"

const metadata = Result.getOrThrow(itemsMetadata)
const table = Result.getOrThrow(itemsTable)
const options = { locale: readerTags.english, search: itemsSearch, words: readableItemCodes }
const addressOptions = { prefix: "", columns: table.columns }

const messyRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }).pipe(
    Stream.runCollect,
    Effect.map(A.map(itemsDerived.row))
  )
)

const within: {
  (range: RelativeRange): (property: string) => TableQuery
  (property: string, range: RelativeRange): TableQuery
} = dual(2, (property: string, range: RelativeRange) =>
  setWithin(TableQuery.empty, PropertyApiName.make(property), O.some(range))
)

// Noon in UTC, so the reader's day is the same day in any zone within eleven hours of it.
const noonOf = (day: string) => DateTime.toEpochMillis(DateTime.makeUnsafe(`${day}T12:00:00.000Z`))

describe("the days a relative range covers", () => {
  it.each([
    ["2024-02-29", "Last7Days", "2024-02-23", "2024-02-29"],
    ["2024-02-29", "Last30Days", "2024-01-31", "2024-02-29"],
    ["2024-02-29", "ThisMonth", "2024-02-01", "2024-02-29"],
    ["2024-02-29", "ThisYear", "2024-01-01", "2024-12-31"],
    ["2024-12-31", "ThisMonth", "2024-12-01", "2024-12-31"],
    ["2024-12-31", "Last7Days", "2024-12-25", "2024-12-31"],
    ["2025-01-01", "Last7Days", "2024-12-26", "2025-01-01"],
    ["2025-01-01", "Last30Days", "2024-12-03", "2025-01-01"],
    ["2025-01-01", "ThisYear", "2025-01-01", "2025-12-31"]
  ] as const)("on %s, %s runs from %s to %s", (today, range, from, to) => {
    expect(daysOf(range, today)).toEqual({ from, to })
  })
})

layer(scratchItemsLayer)("the rows a relative range keeps against the oracle", (it) => {
  it.effect(
    "keeps the first received days in each range, today read from the clock when the query runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      yield* TestClock.setTime(noonOf("2025-12-06"))
      const counted = (range: RelativeRange) =>
        Effect.map(source.rows(within("firstReceivedOn", range)), (found) => found.matching)
      const counts = yield* Effect.all(
        [counted("Last30Days"), counted("Last7Days"), counted("ThisMonth"), counted("ThisYear")],
        {
          concurrency: 1
        }
      )
      expect(counts).toEqual([2, 2, 2, 14])
      // A year later the same query keeps the days of that year: the range is kept, never its days.
      yield* TestClock.setTime(noonOf("2026-12-06"))
      const later = yield* counted("ThisYear")
      expect(later).toBe(0)
    })
  )

  it.effect(
    "keeps a derived day and an instant within a range too, and counts the summary over the same rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      yield* TestClock.setTime(noonOf("2026-03-01"))
      expect((yield* source.rows(within("discontinuedOn", "ThisYear"))).matching).toBe(5)
      yield* TestClock.setTime(noonOf("2026-01-15"))
      const added = within("createdAt", "Last30Days")
      expect((yield* source.rows(added)).matching).toBe(155)
      const summary = yield* source.summary(added, SummaryRequest.make({ totals: [], coverage: [] }))
      expect(summary.rows).toBe(155)
    })
  )
})

layer(scratchItemsLayer)("the facets under a relative range", (it) => {
  const countsOf = (facet: Facet): ReadonlyArray<readonly [unknown, number]> =>
    Facet.guards.Values(facet)
      ? [...A.map(facet.values, (found) => [found.value, found.count] as const), ["", facet.blank] as const]
      : []

  it.effect.each(["And", "Or"] as const)(
    "count, under %s, what the same chips count over the rows the range keeps, with two chips on two columns",
    Effect.fnUntraced(function* (join): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      yield* TestClock.setTime(noonOf("2025-12-06"))
      const chips = setJoin(
        addCondition(
          addCondition(TableQuery.empty, Filter.oneOf("category", ["Supplies"])),
          Filter.lte("quantityOnHand", 499)
        ),
        join
      )
      const ranged = setWithin(chips, PropertyApiName.make("firstReceivedOn"), O.some("ThisYear"))
      const kept = (yield* source.rows(within("firstReceivedOn", "ThisYear"))).rows
      const requests = [
        FacetRequest.cases.Values.make({ property: PropertyApiName.make("category") }),
        FacetRequest.cases.Values.make({ property: PropertyApiName.make("uom") })
      ] as const
      const found = yield* source.facets(ranged, requests)
      const expected = yield* TableSource.held(kept, metadata, options).facets(chips, requests)
      expect(A.map(found, countsOf)).toEqual(A.map(expected, countsOf))
      // The range is kept on the outside: under "all" the category facet still leaves its own chip out.
      expect(A.reduce(A.head(found).pipe(O.getOrThrow, countsOf), 0, (sum, [, count]) => sum + count)).toBeGreaterThan(
        0
      )
    })
  )

  it.effect(
    "leaves a column's own range out of its own bounds, as its own chips are",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      yield* TestClock.setTime(noonOf("2025-12-06"))
      const bounds = FacetRequest.cases.Bounds.make({ property: PropertyApiName.make("firstReceivedOn") })
      const [ranged] = yield* source.facets(within("firstReceivedOn", "Last30Days"), [bounds])
      const [open] = yield* source.facets(TableQuery.empty, [bounds])
      expect(ranged).toEqual(open)
    })
  )
})

describe("a relative range as the query keeps it", () => {
  const firstReceived = PropertyApiName.make("firstReceivedOn")

  it("replaces the days picked on the column, and goes with none", () => {
    const picked = setDays(TableQuery.empty, firstReceived, O.some({ from: "2024-01-01", to: O.none() }))
    const ranged = setWithin(picked, firstReceived, O.some("Last30Days"))
    assertNone(ranged.where)
    expect(withinChosen(ranged, firstReceived)).toEqual(O.some("Last30Days"))
    expect(withinChosen(setWithin(ranged, firstReceived, O.none()), firstReceived)).toEqual(O.none())
  })

  it("is kept in the address as the range, and read back", () => {
    const query = within("firstReceivedOn", "Last30Days")
    const entries = writeQuery(query, addressOptions)
    expect(entries).toEqual([["within", "firstReceivedOn.Last30Days"]])
    const back = readQuery(entries, addressOptions)
    expect(back.refused).toEqual([])
    expect(back.value.within).toEqual(query.within)
  })

  it("refuses a range on a column that holds no days, or a range it does not know, and keeps the rest", () => {
    const back = readQuery(
      [["within", "name.Last7Days,firstReceivedOn.Tomorrow,discontinuedOn.ThisYear"]],
      addressOptions
    )
    expect(back.refused).toEqual(["within: name holds no days", 'within: "Tomorrow" is not a range of days'])
    expect(A.map(back.value.within, (found) => `${found.property}.${found.range}`)).toEqual(["discontinuedOn.ThisYear"])
  })
})
