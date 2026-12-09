/**
 * The interpreter over the 155 Ready rows of `items_messy.csv`, against answers computed without it: a hand-written
 * script sorted and filtered the same rows in plain JavaScript (an exact decimal compare, the base and numeric
 * collator, blanks after values both ways, ties in file order). Each query reads its count, its first three SKUs and
 * its last SKU.
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"

import { readerTags } from "@beep/locale/LocaleTag"
import * as FilterModel from "@beep/table-schema/Filter"
import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import { TableQuery } from "@beep/table-schema/TableQuery"

import { interpret } from "@inventory/data-table/Interpret.rules"

import { itemsMetadata, itemsSearch, readableItemCodes } from "../DataTable.data.tsx"
import { itemsDerived } from "../ItemsDerived.data.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../source/ScratchItems.layer.ts"
import { ItemSample } from "../source/ScratchItems.query.ts"

const metadata = Result.getOrThrow(itemsMetadata)

// The search reads the items table's text columns as shown (the name, the SKU, the category in the catalog's words, the
// unit and the tags).
const options = { locale: readerTags.english, search: itemsSearch, words: readableItemCodes }

const key: {
  (direction: "Asc" | "Desc"): (property: string) => PropertyOrdering
  (property: string, direction: "Asc" | "Desc"): PropertyOrdering
} = dual(2, (property: string, direction: "Asc" | "Desc") =>
  PropertyOrdering.make({ property: PropertyApiName.make(property), direction: O.some(direction) })
)

const where = (filter: FilterModel.ObjectFilter) => TableQuery.make({ where: O.some(filter) })

interface Expected {
  readonly count: number
  readonly first: ReadonlyArray<string>
  readonly last: string
}

const blanks = [
  "AME-7813",
  "ZWF-1191",
  "AAT-7076",
  "LSU-7088",
  "RWU-8497",
  "UFK-1436",
  "PMA-8603",
  "PGU-4585",
  "LPM-9068",
  "QCZ-5391",
  "PKH-0105",
  "QMZ-4792",
  "JLJ-6632",
  "NQH-4500",
  "SQX-5177",
  "CGP-8773",
  "FDX-5264",
  "CJL-7383",
  "KNZ-1380",
  "TQE-4924",
  "EMQ-4492",
  "CVZ-8180"
]

const supplies = FilterBehavior.eq("category", "Supplies")
const underFiveHundred = FilterBehavior.lt("quantityOnHand", 500)

const oracle: ReadonlyArray<readonly [string, TableQuery, Expected]> = [
  [
    "Q1 sort by quantity, largest first",
    TableQuery.make({ orderBy: [key("quantityOnHand", "Desc")] }),
    { count: 155, first: ["XPT-5900", "GWV-6853", "KZW-7683"], last: "YVH-6686" }
  ],
  [
    "Q2 sort by category, then unit cost largest first",
    TableQuery.make({ orderBy: [key("category", "Asc"), key("unitCost", "Desc")] }),
    { count: 155, first: ["GQE-1239", "TLE-8163", "PHG-5450"], last: "VBM-0657" }
  ],
  [
    "Q3 sort by first received, oldest first",
    TableQuery.make({ orderBy: [key("firstReceivedOn", "Asc")] }),
    { count: 155, first: ["TAP-3952", "YFK-3237", "EBV-7767"], last: "CVZ-8180" }
  ],
  [
    "Q4 sort by first received, newest first",
    TableQuery.make({ orderBy: [key("firstReceivedOn", "Desc")] }),
    { count: 155, first: ["KUX-3681", "CCS-4847", "ZCV-7984"], last: "CVZ-8180" }
  ],
  [
    "Q5 sort by name",
    TableQuery.make({ orderBy: [key("name", "Asc")] }),
    { count: 155, first: ["CJH-7015", "GLJ-0525", "UHW-2500"], last: "WUQ-4353" }
  ],
  [
    "Q5b names starting with steel, sorted",
    TableQuery.make(
      Struct.assign(where(FilterBehavior.startsWith("name", "steel")), { orderBy: [key("name", "Asc")] })
    ),
    { count: 11, first: ["MAS-4587", "NNW-7155", "CHM-1251"], last: "GCV-0767" }
  ],
  [
    "Q6 category is any of Supplies",
    where(FilterBehavior.oneOf("category", ["Supplies"])),
    { count: 37, first: ["RTN-7687", "YTY-5462", "ZWF-1191"], last: "HUC-4272" }
  ],
  [
    "Q7 Supplies and under 500",
    where(FilterBehavior.every([supplies, underFiveHundred])),
    { count: 13, first: ["RTN-7687", "YTY-5462", "KVV-6957"], last: "TZX-2522" }
  ],
  [
    "Q7s Supplies and under 500, by quantity",
    TableQuery.make(
      Struct.assign(where(FilterBehavior.every([supplies, underFiveHundred])), {
        orderBy: [key("quantityOnHand", "Asc")]
      })
    ),
    { count: 13, first: ["RTN-7687", "KVV-6957", "APR-9544"], last: "TFT-7337" }
  ],
  [
    "Q8 Supplies or under 500",
    where(FilterBehavior.some([supplies, underFiveHundred])),
    { count: 66, first: ["RTN-7687", "YTY-5462", "YYE-9806"], last: "HUC-4272" }
  ],
  [
    "Q9 search steel",
    TableQuery.make({ search: "steel" }),
    { count: 11, first: ["NNW-7155", "LSU-7088", "VBM-0657"], last: "CJL-7383" }
  ],
  [
    "Q9b search steel tube",
    TableQuery.make({ search: "steel tube" }),
    { count: 3, first: ["LSU-7088", "ZHM-0820", "XND-2338"], last: "XND-2338" }
  ],
  [
    "Q10 name contains TAPE",
    where(FilterBehavior.containsText("name", "TAPE")),
    { count: 4, first: ["YTY-5462", "APR-9544", "SKK-1976"], last: "EZN-7803" }
  ],
  ["Q10c name ends with GRÖSSE", where(FilterBehavior.endsWith("name", "GRÖSSE")), { count: 0, first: [], last: "" }],
  [
    "Q10d name ends with größe",
    where(FilterBehavior.endsWith("name", "größe")),
    { count: 1, first: ["VBM-0657"], last: "VBM-0657" }
  ],
  [
    "Q11 unit cost from 100 to 200",
    where(FilterBehavior.every([FilterBehavior.gte("unitCost", "100"), FilterBehavior.lte("unitCost", "200")])),
    { count: 8, first: ["TJF-4602", "BLM-7910", "BGK-0668"], last: "DZG-9684" }
  ],
  [
    "Q12 first received is not set",
    where(FilterBehavior.isNull("firstReceivedOn")),
    { count: 22, first: ["AME-7813", "ZWF-1191", "AAT-7076"], last: "CVZ-8180" }
  ],
  [
    "Q13 category is not Supplies",
    where(FilterBehavior.ne("category", "Supplies")),
    { count: 118, first: ["XRR-0266", "TJF-4602", "YYE-9806"], last: "PHG-5450" }
  ],
  [
    "Q14 tags has hazmat",
    where(FilterBehavior.contains("tags", "hazmat")),
    { count: 13, first: ["APR-9544", "SKK-1976", "DUY-5037"], last: "DZG-9684" }
  ],
  [
    "Q15 lot tracked",
    where(FilterBehavior.eq("lotTracked", true)),
    { count: 34, first: ["AME-7813", "PVU-3982", "AMU-5143"], last: "EZE-6734" }
  ],
  [
    "Q16 search hazmat",
    TableQuery.make({ search: "hazmat" }),
    { count: 13, first: ["APR-9544", "SKK-1976", "DUY-5037"], last: "DZG-9684" }
  ],
  [
    "Q17 search raw-materials",
    TableQuery.make({ search: "raw-materials" }),
    { count: 35, first: ["TJF-4602", "CJH-7015", "NNW-7155"], last: "CLA-2044" }
  ]
]

const messyRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }).pipe(
    Stream.runCollect,
    Effect.map(A.map(itemsDerived.row))
  )
)

layer(scratchItemsLayer)("the interpreter against the messy sample's oracle", (it) => {
  A.forEach(oracle, ([name, query, expected]) => {
    it.effect(
      name,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
        const rows = yield* messyRows
        const found = Result.getOrThrow(interpret(query, rows, metadata, options))
        const skus = A.map(found.rows, (row) => row.sku)
        expect({
          held: found.held,
          count: found.matching,
          first: A.take(skus, 3),
          last: A.last(skus)
        }).toEqual({ held: 155, ...expected, last: O.liftPredicate(expected.last, Str.isNonEmpty) })
      })
    )
  })

  it.effect(
    "puts the 22 blank days last both ways, in file order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const tail = (direction: "Asc" | "Desc") =>
        A.map(
          A.takeRight(
            Result.getOrThrow(
              interpret(TableQuery.make({ orderBy: [key("firstReceivedOn", direction)] }), rows, metadata, options)
            ).rows,
            23
          ),
          (row) => row.sku
        )
      expect([tail("Asc"), tail("Desc")]).toEqual([
        ["KUX-3681", ...blanks],
        ["TAP-3952", ...blanks]
      ])
    })
  )

  it.effect(
    "keeps the zeros of a descending quantity sort in file order, and 'is at most 499' equals 'under 500'",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const skusOf = (query: TableQuery) =>
        A.map(Result.getOrThrow(interpret(query, rows, metadata, options)).rows, (row) => row.sku)
      const atMost = skusOf(where(FilterBehavior.every([supplies, FilterBehavior.lte("quantityOnHand", 499)])))
      expect(atMost).toEqual(skusOf(where(FilterBehavior.every([supplies, underFiveHundred]))))
      const zeros = A.filter(rows, (row) => row.quantityOnHand === 0)
      const descending = skusOf(TableQuery.make({ orderBy: [key("quantityOnHand", "Desc")] }))
      expect(A.takeRight(descending, zeros.length)).toEqual(A.map(zeros, (row) => row.sku))
    })
  )

  it.effect(
    "refuses a quantity of 21.5, which is a number and still not a whole one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const rows = yield* messyRows
      const result = interpret(where(FilterBehavior.eq("quantityOnHand", 21.5)), rows, metadata, options)
      expect(A.map(result.pipe(Result.flip, Result.getOrThrow).reasons, (reason) => reason.type)).toEqual([
        "OperandUnreadable"
      ])
    })
  )
})
