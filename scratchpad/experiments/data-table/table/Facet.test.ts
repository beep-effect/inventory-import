/**
 * The facet rules over the 155 Ready rows of `items_messy.csv`. The counts are checked against answers computed without
 * the interpreter: a throwaway script, kept outside the repository, counted the same rows' category, unit and tags in
 * plain Python, alone, under a quantity bound, and under an "any" join with Lot tracked.
 */
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"

import * as Filter from "../core/Filter/index.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { itemsMetadata, itemsSearch, itemsWords } from "../DataTable.data.tsx"
import { ScratchItemsApi, scratchItemsLayer } from "../source/ScratchItems.layer.ts"
import { ItemSample } from "../source/ScratchItems.query.ts"
import type { Facet } from "./Facet.ts"
import { FacetRequest } from "./Facet.ts"
import { facetBounds, facetScope, facetValues, withoutProperty } from "./Facet.rules.ts"
import { addCondition, setJoin, setSearch } from "./QueryEdit.rules.ts"
import { TableQuery } from "./TableQuery.ts"
import { TableSource } from "./TableSource.ts"

const metadata = Result.getOrThrow(itemsMetadata)
const options = { locale: "en", search: itemsSearch, words: itemsWords }
const name = PropertyApiName.make

const messyRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }))
)

const counts = (facet: Facet): Readonly<Record<string, number>> =>
  facet._tag === "Values"
    ? { ...R.fromEntries(A.map(facet.values, (found) => [String(found.value), found.count] as const)), "": facet.blank }
    : {}

const values = (property: string) => FacetRequest.cases.Values.make({ property: name(property) })

const lowStock = Filter.lte("quantityOnHand", 499)
const supplies = Filter.oneOf("category", ["Supplies"])
const lotTracked = Filter.eq("lotTracked", true)

layer(scratchItemsLayer)("the facets of held rows", (it) => {
  it.effect(
    "counts each category and unit of every row, with Not set at 0, as the script counted them",
    Effect.fnUntraced(function* () {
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
    "counts a column's values in the rows the other filters leave, never its own",
    Effect.fnUntraced(function* () {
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
    "under the any join, counts the rows that would show if that value alone were ticked",
    Effect.fnUntraced(function* () {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      const query = pipe(TableQuery.empty, addCondition(lotTracked), addCondition(supplies), setJoin("Or"))
      expect(counts(Result.getOrThrow(facetValues(held, query, values("category"))))).toEqual({
        Components: 58,
        FinishedGoods: 56,
        Packaging: 54,
        RawMaterials: 62,
        Supplies: 61,
        "": 34
      })
    })
  )

  it.effect(
    "counts a list by its elements, and its blank rows",
    Effect.fnUntraced(function* () {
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
    Effect.fnUntraced(function* () {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      const searched = Result.getOrThrow(facetValues(held, setSearch(TableQuery.empty, "tape"), values("category")))
      expect(counts(searched).Supplies).toEqual(4)
      const cut = Result.getOrThrow(
        facetValues(held, TableQuery.empty, FacetRequest.cases.Values.make({ property: name("uom"), limit: 2 }))
      )
      expect(cut._tag === "Values" ? [cut.values.length, cut.distinct, cut.truncated] : []).toEqual([2, 5, true])
    })
  )

  it.effect(
    "finds a column's lowest and highest value in the rows the other filters leave",
    Effect.fnUntraced(function* () {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      const all = Result.getOrThrow(facetBounds(held, TableQuery.empty, name("quantityOnHand")))
      const ofSupplies = Result.getOrThrow(
        facetBounds(held, pipe(TableQuery.empty, addCondition(supplies), addCondition(lowStock)), name("quantityOnHand"))
      )
      expect(
        A.map([all, ofSupplies], (facet) => (facet._tag === "Bounds" ? [facet.min, facet.max, facet.blank] : []))
      ).toEqual([
        [O.some(0), O.some(4869), 0],
        [O.some(0), O.some(4426), 0]
      ])
    })
  )

  it.effect(
    "refuses a column that is not there, and answers the held source's facets in one call",
    Effect.fnUntraced(function* () {
      const rows = yield* messyRows
      const held = { rows, metadata, options }
      expect(Result.isFailure(facetValues(held, TableQuery.empty, values("colour")))).toBe(true)
      const source = TableSource.held(rows, metadata, options)
      const facets = yield* source.facets(TableQuery.empty, [
        values("category"),
        FacetRequest.cases.Bounds.make({ property: name("quantityOnHand") })
      ])
      expect(A.map(facets, (facet) => facet._tag)).toEqual(["Values", "Bounds"])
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
        Filter.some([lowStock, mixed, supplies])
      )
  })
})
