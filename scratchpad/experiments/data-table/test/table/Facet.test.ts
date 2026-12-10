/**
 * The facet rules over the 155 Ready rows of `items_messy.csv`. The counts are checked against answers computed without
 * the interpreter: a throwaway script, kept outside the repository, counted the same rows' category, unit and tags in
 * plain Python, alone, under a quantity bound, and under an "any" join with Lot tracked.
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"

import { readerTags } from "@beep/locale/LocaleTag"
import { Facet, FacetRequest } from "@beep/table-schema/Facet"
import * as Filter from "@beep/table-schema/FilterBehavior"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { QueryRefused } from "@beep/table-schema/QueryRefused"
import { TableQuery } from "@beep/table-schema/TableQuery"

import { facetBounds, facetScope, facetValues, withoutProperty } from "@inventory/data-table/Facet.rules"
import { addCondition, setJoin, setSearch } from "@inventory/data-table/QueryEdit.rules"
import { TableSource } from "@inventory/data-table/TableSource.rules"

import { itemsMetadata, itemsSearch, readableItemCodes } from "../../DataTable.data.tsx"
import { itemsDerived } from "../../ItemsDerived.data.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../../source/ScratchItems.layer.ts"
import { ItemSample } from "../../source/ScratchItems.query.ts"

const metadata = Result.getOrThrow(itemsMetadata)
const options = { locale: readerTags.english, search: itemsSearch, words: readableItemCodes }
const name = PropertyApiName.make

const messyRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }).pipe(
    Stream.runCollect,
    Effect.map(A.map(itemsDerived.row))
  )
)

const counts = (facet: Facet): Readonly<Record<string, number>> =>
  Facet.guards.Values(facet)
    ? { ...R.fromEntries(A.map(facet.values, (found) => [String(found.value), found.count] as const)), "": facet.blank }
    : {}

const values = (property: string) => FacetRequest.cases.Values.make({ property: name(property) })

const lowStock = Filter.lte("quantityOnHand", 499)
const supplies = Filter.oneOf("category", ["Supplies"])
const lotTracked = Filter.eq("lotTracked", true)

layer(scratchItemsLayer)("the facets of held rows", (it) => {
  it.effect(
    "counts each category and unit of every row, with Not set at 0, as the script counted them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      const category = Result.getOrThrow(facetValues(held, TableQuery.empty, values("category")))
      const uom = Result.getOrThrow(facetValues(held, TableQuery.empty, values("uom")))
      expect(counts(category)).toEqual({
        Components: 29,
        FinishedGoods: 26,
        Packaging: 28,
        RawMaterials: 35,
        Supplies: 37,
        "": 0
      })
      expect(counts(uom)).toEqual({ BX: 44, EA: 63, KG: 20, L: 13, M: 15, "": 0 })
    })
  )

  it.effect(
    "lists a column's values in the order it sorts by: a code by the words shown, not as its property declares them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      const order = (property: string) =>
        facetValues(held, TableQuery.empty, values(property)).pipe(
          Result.map((facet) => (Facet.guards.Values(facet) ? A.map(facet.values, (found) => found.value) : [])),
          Result.getOrThrow
        )
      // Declared RawMaterials first; the words shown read components, finished-goods, packaging, raw-materials, supplies.
      expect(order("category")).toEqual(["Components", "FinishedGoods", "Packaging", "RawMaterials", "Supplies"])
      expect(order("uom")).toEqual(["BX", "EA", "KG", "L", "M"])
      expect(order("lotTracked")).toEqual([true, false])
    })
  )

  it.effect(
    "counts a column's values in the rows the other filters leave, never its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      const query = pipe(TableQuery.empty, addCondition(lowStock), addCondition(supplies))
      const category = Result.getOrThrow(facetValues(held, query, values("category")))
      const uom = Result.getOrThrow(facetValues(held, query, values("uom")))
      expect(counts(category)).toEqual({
        Components: 5,
        FinishedGoods: 7,
        Packaging: 8,
        RawMaterials: 9,
        Supplies: 13,
        "": 0
      })
      expect(counts(uom)).toEqual({ BX: 2, EA: 3, KG: 0, L: 8, M: 0, "": 0 })
    })
  )

  it.effect(
    "under the any join, counts the rows that ticking the value would show, the facet's own ticks kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      // The oracle, read off the rows without the interpreter: a row shows when it is lot tracked, a supply, or holds
      // the value ticked next (Not set: no category, which no row lacks).
      const shown = (category: string | undefined) =>
        A.filter(rows, (row) => row.lotTracked || row.category === "Supplies" || row.category === category).length
      const query = pipe(TableQuery.empty, addCondition(lotTracked), addCondition(supplies), setJoin("Or"))
      expect(counts(Result.getOrThrow(facetValues(held, query, values("category"))))).toEqual({
        Components: shown("Components"),
        FinishedGoods: shown("FinishedGoods"),
        Packaging: shown("Packaging"),
        RawMaterials: shown("RawMaterials"),
        Supplies: shown("Supplies"),
        "": shown(undefined)
      })
      // The reviewer's case: Supplies ticked and at most 499 on hand, joined by any. Ticking Raw materials shows 92.
      const low = pipe(TableQuery.empty, addCondition(supplies), addCondition(lowStock), setJoin("Or"))
      const lowShown = (category: string) =>
        A.filter(rows, (row) => row.quantityOnHand <= 499 || row.category === "Supplies" || row.category === category)
          .length
      const lowCounts = facetValues(held, low, values("category")).pipe(Result.getOrThrow, counts)
      expect([lowCounts.RawMaterials, lowCounts.Components]).toEqual([lowShown("RawMaterials"), lowShown("Components")])
      expect(lowCounts.RawMaterials).toBe(92)
    })
  )

  it.effect(
    "says how many held rows are blank whatever the query, so Not set is offered only where a row is blank",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      const query = pipe(TableQuery.empty, addCondition(lowStock))
      const heldBlank = (property: string) => {
        const facet = Result.getOrThrow(facetValues(held, query, values(property)))
        return Facet.guards.Values(facet) ? facet.held : -1
      }
      expect([heldBlank("category"), heldBlank("uom"), heldBlank("tags")]).toEqual([
        0,
        0,
        A.filter(rows, (row) => A.isReadonlyArrayEmpty(row.tags)).length
      ])
      expect(heldBlank("tags")).toBe(45)
    })
  )

  it.effect(
    "counts a list by its elements, and its blank rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const tags = Result.getOrThrow(facetValues({ rows, metadata, options }, TableQuery.empty, values("tags")))
      expect(counts(tags)).toEqual({
        bulk: 17,
        domestic: 17,
        "food-safe": 13,
        fragile: 24,
        hazmat: 13,
        imported: 18,
        kitted: 23,
        metal: 2,
        oversize: 18,
        rohs: 24,
        seasonal: 11,
        "": 45
      })
    })
  )

  it.effect(
    "keeps the search in every count, and lists at most the limit asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      const searched = Result.getOrThrow(facetValues(held, setSearch(TableQuery.empty, "tape"), values("category")))
      expect(counts(searched).Supplies).toEqual(4)
      const cut = Result.getOrThrow(
        facetValues(held, TableQuery.empty, FacetRequest.cases.Values.make({ property: name("uom"), limit: 2 }))
      )
      expect(Facet.guards.Values(cut) ? [cut.values.length, cut.distinct, cut.truncated] : []).toEqual([2, 5, true])
    })
  )

  it.effect(
    "finds a column's lowest and highest value in the rows the other filters leave",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      const all = Result.getOrThrow(facetBounds(held, TableQuery.empty, name("quantityOnHand")))
      const ofSupplies = Result.getOrThrow(
        facetBounds(
          held,
          pipe(TableQuery.empty, addCondition(supplies), addCondition(lowStock)),
          name("quantityOnHand")
        )
      )
      // Under "any" a range ORed with the others can bring in any row: its ends are the whole column's.
      const underAny = Result.getOrThrow(
        facetBounds(
          held,
          pipe(TableQuery.empty, addCondition(supplies), addCondition(lotTracked), setJoin("Or")),
          name("quantityOnHand")
        )
      )
      expect(
        A.map([all, ofSupplies, underAny], (facet) =>
          Facet.guards.Bounds(facet) ? [facet.min, facet.max, facet.blank] : []
        )
      ).toEqual([
        [O.some(0), O.some(4869), 0],
        [O.some(0), O.some(4426), 0],
        [O.some(0), O.some(4869), 0]
      ])
    })
  )

  it.effect(
    "refuses a column that is not there, and answers the held source's facets in one call",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      assertDefined(facetValues(held, TableQuery.empty, values("colour")).pipe(Result.flip, Result.getOrThrow))
      const source = TableSource.held(rows, metadata, options)
      const facets = yield* source.facets(TableQuery.empty, [
        values("category"),
        FacetRequest.cases.Bounds.make({ property: name("quantityOnHand") })
      ])
      expect(A.map(facets, Facet.guards.Values)).toEqual([true, false])
      expect(A.map(facets, Facet.guards.Bounds)).toEqual([false, true])
    })
  )
})

describe("which conditions a facet leaves out", () => {
  it("leaves out a property's own conditions and keeps a condition that mixes properties", () => {
    const mixed = Filter.some([supplies, lowStock])
    const query = pipe(TableQuery.empty, addCondition(supplies), addCondition(lowStock), addCondition(mixed))
    expect(withoutProperty(query, name("category"))).toEqual([lowStock, mixed])
    expect(facetScope(TableQuery.empty, name("category"), supplies)).toEqual(supplies)
    expect(facetScope(setJoin(query, "Or"), name("category"), supplies)).toEqual(
      Filter.some([supplies, lowStock, mixed, supplies])
    )
    expect(facetScope(query, name("category"), supplies)).toEqual(Filter.every([lowStock, mixed, supplies]))
  })
})
