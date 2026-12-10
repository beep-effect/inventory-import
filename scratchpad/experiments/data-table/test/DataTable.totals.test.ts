/**
 * The totals of the messy sample's stored rows, through the held source as the screen asks for them, against the rule 9
 * oracle: numbers worked out apart from the engine (Python's Decimal over the same stored rows, with no filter, Category
 * Supplies, Category Finished goods and UoM BX), written here as they came out.
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"
import type * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"
import * as Filter from "@beep/table-schema/FilterBehavior"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { QueryRefused } from "@beep/table-schema/QueryRefused"
import { TableQuery } from "@beep/table-schema/TableQuery"
import { ColumnView, TableView } from "@beep/table-schema/TableView"
import type { Calculation, TableSummary } from "@beep/table-schema/Totals"
import { SummaryRequest, TotalRequest, TotalValue } from "@beep/table-schema/Totals"

import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { TableSource } from "@inventory/data-table/TableSource.rules"
import { summaryRequestOf } from "@inventory/data-table/TotalChoice.rules"

import { itemsMetadata, itemsSearch, itemsTable, readableItemCodes } from "../DataTable.data.tsx"
import { itemsDerived } from "../ItemsDerived.data.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../source/ScratchItems.layer.ts"
import { ItemSample } from "../source/ScratchItems.query.ts"

// What a drawn cell reads, its tags left out: a plain-text cell carries its text on hover too.
// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

const textOf = (element: React.ReactElement): string =>
  Str.replace(/<[^>]*>/g, "")(ReactDOMServer.renderToStaticMarkup(element))

const metadata = Result.getOrThrow(itemsMetadata)
const table = Result.getOrThrow(itemsTable)
const options = { locale: readerTags.english, search: itemsSearch, words: readableItemCodes }

const messyRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }).pipe(
    Stream.runCollect,
    Effect.map(A.map(itemsDerived.row))
  )
)

// What the oracle wrote for each column and calculation: a count, "n of m" for Filled, the exact digits, a day or an
// instant, and "MIXED" with the units in the order first met. Distinct under a quantity counts each number in each
// unit once (PG1), as the same oracle counted the distinct value-and-unit pairs. An average of Unit cost is the exact
// mean rounded half to even to the decimals a cost may hold (decision an-average-of-money-keeps-the-columns-decimals);
// Python's Decimal quantized with ROUND_HALF_EVEN gave each.
const oracle: Readonly<Record<string, Readonly<Record<string, Partial<Record<Calculation, string>>>>>> = {
  all: {
    name: { Filled: "155 of 155", ExactDistinct: "120" },
    sku: { Filled: "155 of 155", ExactDistinct: "155" },
    category: { Filled: "155 of 155", ExactDistinct: "5" },
    uom: { Filled: "155 of 155", ExactDistinct: "5" },
    unitCost: {
      Filled: "155 of 155",
      ExactDistinct: "155",
      Sum: "20580.0011",
      Avg: "132.7742",
      Min: "0.19",
      Max: "862.53",
      Median: "28.67"
    },
    quantityOnHand: {
      Filled: "155 of 155",
      ExactDistinct: "130",
      Sum: "MIXED BX,L,KG,EA,M",
      Avg: "MIXED BX,L,KG,EA,M",
      Min: "MIXED BX,L,KG,EA,M",
      Max: "MIXED BX,L,KG,EA,M",
      Median: "MIXED BX,L,KG,EA,M"
    },
    reorderPoint: {
      Filled: "71 of 155",
      ExactDistinct: "69",
      Sum: "MIXED KG,L,EA,BX,M",
      Avg: "MIXED KG,L,EA,BX,M",
      Min: "MIXED KG,L,EA,BX,M",
      Max: "MIXED KG,L,EA,BX,M",
      Median: "MIXED KG,L,EA,BX,M"
    },
    isActive: { Filled: "155 of 155", ExactDistinct: "2" },
    lotTracked: { Filled: "155 of 155", ExactDistinct: "2" },
    tags: { Filled: "110 of 155", ExactDistinct: "11" },
    firstReceivedOn: {
      Filled: "133 of 155",
      ExactDistinct: "132",
      Min: "2019-01-02",
      Max: "2025-12-06",
      Median: "2022-07-15"
    },
    discontinuedOn: {
      Filled: "9 of 155",
      ExactDistinct: "9",
      Min: "2025-02-14",
      Max: "2026-05-09",
      Median: "2026-02-25"
    },
    dimensions: { Filled: "93 of 155", ExactDistinct: "93" },
    vendors: { Filled: "126 of 155", ExactDistinct: "232" },
    createdAt: {
      Filled: "155 of 155",
      ExactDistinct: "1",
      Min: "2026-01-01T00:00:00.000Z",
      Max: "2026-01-01T00:00:00.000Z"
    }
  },
  supplies: {
    name: { Filled: "37 of 37", ExactDistinct: "28" },
    sku: { Filled: "37 of 37", ExactDistinct: "37" },
    category: { Filled: "37 of 37", ExactDistinct: "1" },
    uom: { Filled: "37 of 37", ExactDistinct: "3" },
    unitCost: {
      Filled: "37 of 37",
      ExactDistinct: "37",
      Sum: "977.38",
      Avg: "26.4157",
      Min: "1.34",
      Max: "59.56",
      Median: "24.21"
    },
    quantityOnHand: {
      Filled: "37 of 37",
      ExactDistinct: "31",
      Sum: "MIXED L,BX,EA",
      Avg: "MIXED L,BX,EA",
      Min: "MIXED L,BX,EA",
      Max: "MIXED L,BX,EA",
      Median: "MIXED L,BX,EA"
    },
    reorderPoint: {
      Filled: "20 of 37",
      ExactDistinct: "19",
      Sum: "MIXED L,BX,EA",
      Avg: "MIXED L,BX,EA",
      Min: "MIXED L,BX,EA",
      Max: "MIXED L,BX,EA",
      Median: "MIXED L,BX,EA"
    },
    isActive: { Filled: "37 of 37", ExactDistinct: "2" },
    lotTracked: { Filled: "37 of 37", ExactDistinct: "2" },
    tags: { Filled: "24 of 37", ExactDistinct: "11" },
    firstReceivedOn: {
      Filled: "33 of 37",
      ExactDistinct: "33",
      Min: "2019-01-02",
      Max: "2025-12-02",
      Median: "2023-01-07"
    },
    discontinuedOn: {
      Filled: "1 of 37",
      ExactDistinct: "1",
      Min: "2025-04-25",
      Max: "2025-04-25",
      Median: "2025-04-25"
    },
    dimensions: { Filled: "23 of 37", ExactDistinct: "23" },
    vendors: { Filled: "30 of 37", ExactDistinct: "55" },
    createdAt: {
      Filled: "37 of 37",
      ExactDistinct: "1",
      Min: "2026-01-01T00:00:00.000Z",
      Max: "2026-01-01T00:00:00.000Z"
    }
  },
  finishedGoods: {
    name: { Filled: "26 of 26", ExactDistinct: "22" },
    sku: { Filled: "26 of 26", ExactDistinct: "26" },
    category: { Filled: "26 of 26", ExactDistinct: "1" },
    uom: { Filled: "26 of 26", ExactDistinct: "1" },
    unitCost: {
      Filled: "26 of 26",
      ExactDistinct: "26",
      Sum: "11179.75",
      Avg: "429.9904",
      Min: "44.7",
      Max: "862.53",
      Median: "354.185"
    },
    quantityOnHand: {
      Filled: "26 of 26",
      ExactDistinct: "21",
      Sum: "61542",
      Avg: "2367",
      Min: "0",
      Max: "4808",
      Median: "2778.5"
    },
    reorderPoint: {
      Filled: "14 of 26",
      ExactDistinct: "14",
      Sum: "4118",
      Avg: "294.14",
      Min: "16",
      Max: "477",
      Median: "325"
    },
    isActive: { Filled: "26 of 26", ExactDistinct: "2" },
    lotTracked: { Filled: "26 of 26", ExactDistinct: "2" },
    tags: { Filled: "17 of 26", ExactDistinct: "9" },
    firstReceivedOn: {
      Filled: "23 of 26",
      ExactDistinct: "23",
      Min: "2019-01-28",
      Max: "2025-12-06",
      Median: "2023-06-03"
    },
    discontinuedOn: {
      Filled: "2 of 26",
      ExactDistinct: "2",
      Min: "2026-02-25",
      Max: "2026-04-18",
      Median: "2026-02-25"
    },
    dimensions: { Filled: "13 of 26", ExactDistinct: "13" },
    vendors: { Filled: "20 of 26", ExactDistinct: "34" },
    createdAt: {
      Filled: "26 of 26",
      ExactDistinct: "1",
      Min: "2026-01-01T00:00:00.000Z",
      Max: "2026-01-01T00:00:00.000Z"
    }
  },
  uomBX: {
    name: { Filled: "44 of 44", ExactDistinct: "40" },
    sku: { Filled: "44 of 44", ExactDistinct: "44" },
    category: { Filled: "44 of 44", ExactDistinct: "3" },
    uom: { Filled: "44 of 44", ExactDistinct: "1" },
    unitCost: {
      Filled: "44 of 44",
      ExactDistinct: "44",
      Sum: "707.8856",
      Avg: "16.0883",
      Min: "0.57",
      Max: "59.56",
      Median: "11.27"
    },
    quantityOnHand: {
      Filled: "44 of 44",
      ExactDistinct: "39",
      Sum: "87424",
      Avg: "1986.91",
      Min: "0",
      Max: "4645",
      Median: "1705.5"
    },
    reorderPoint: {
      Filled: "20 of 44",
      ExactDistinct: "19",
      Sum: "5456",
      Avg: "272.8",
      Min: "34",
      Max: "475",
      Median: "269.5"
    },
    isActive: { Filled: "44 of 44", ExactDistinct: "2" },
    lotTracked: { Filled: "44 of 44", ExactDistinct: "2" },
    tags: { Filled: "30 of 44", ExactDistinct: "10" },
    firstReceivedOn: {
      Filled: "36 of 44",
      ExactDistinct: "36",
      Min: "2019-03-08",
      Max: "2025-06-02",
      Median: "2022-03-16"
    },
    discontinuedOn: {
      Filled: "2 of 44",
      ExactDistinct: "2",
      Min: "2025-02-26",
      Max: "2026-04-14",
      Median: "2025-02-26"
    },
    dimensions: { Filled: "26 of 44", ExactDistinct: "26" },
    vendors: { Filled: "34 of 44", ExactDistinct: "60" },
    createdAt: {
      Filled: "44 of 44",
      ExactDistinct: "1",
      Min: "2026-01-01T00:00:00.000Z",
      Max: "2026-01-01T00:00:00.000Z"
    }
  }
}

const filters = {
  all: O.none(),
  supplies: O.some(Filter.eq("category", "Supplies")),
  finishedGoods: O.some(Filter.eq("category", "FinishedGoods")),
  uomBX: O.some(Filter.eq("uom", "BX"))
}

const calculations: ReadonlyArray<Calculation> = ["Filled", "ExactDistinct", "Sum", "Avg", "Min", "Max", "Median"]

// A result as the oracle writes it.
const written = (result: TotalValue): string =>
  TotalValue.match(result, {
    Counted: ({ count, of }) => O.match(of, { onNone: () => `${count}`, onSome: (rows) => `${count} of ${rows}` }),
    Value: ({ value }) =>
      BigDecimal.isBigDecimal(value)
        ? value.pipe(BigDecimal.normalize, BigDecimal.format)
        : DateTime.isDateTime(value)
          ? DateTime.formatIso(value)
          : `${value}`,
    NotSet: () => "NOT SET",
    MixedUnits: ({ units }) => `MIXED ${A.join(units, ",")}`,
    OutOfRange: () => "OUT OF RANGE",
    NotNumbers: () => "NOT NUMBERS"
  })

// Every column shown with one calculation chosen under it: the ones it does not offer are left out of the request.
const everyColumnWith = (calculation: Calculation) =>
  TableView.make({
    columns: O.getOrThrow(
      A.match(
        A.map(table.columns, (column) =>
          ColumnView.make({ property: PropertyApiName.make(column.property.name), total: O.some(calculation) })
        ),
        { onEmpty: O.none, onNonEmpty: O.some }
      )
    )
  })

layer(scratchItemsLayer)("the totals against the oracle", (it) => {
  it.effect(
    "works out every calculation every column offers as the oracle does, in four slices of the rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      for (const [slice, where] of R.toEntries(filters)) {
        for (const calculation of calculations) {
          const summary = yield* source.summary(
            TableQuery.make({ where }),
            summaryRequestOf(everyColumnWith(calculation), table.columns)
          )
          const found = R.fromEntries(
            A.map(summary.totals, (total) => [total.property, written(total.result)] as const)
          )
          const expected = R.filterMap(R.get(oracle, slice).pipe(O.getOrThrow), (column) =>
            P.isString(column[calculation]) ? Result.succeed(column[calculation]) : Result.failVoid
          )
          expect([slice, calculation, found]).toEqual([slice, calculation, expected])
        }
      }
    })
  )

  it.effect(
    "counts the rows and each column's coverage over the rows the query leaves",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      const view = TableView.make(Struct.assign(everyColumnWith("Count"), { coverage: true }))
      const summary = yield* source.summary(TableQuery.make({}), summaryRequestOf(view, table.columns))
      const coverage = R.fromEntries(
        A.map(summary.coverage, (found) => [found.property, `${found.filled} of 155`] as const)
      )
      expect(summary.rows).toBe(155)
      expect(coverage).toEqual(R.map(R.get(oracle, "all").pipe(O.getOrThrow), (column) => column.Filled))
    })
  )

  it.effect(
    "refuses a calculation the column's type does not admit, with why",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | TableSummary,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const source = TableSource.held(rows, metadata, options)
      const name = PropertyApiName.make("name")
      // The screen never asks it: a column's menu lists only what it offers, and the request leaves out the rest.
      const view = TableView.make({ columns: [ColumnView.make({ property: name, total: O.some("Sum") })] })
      expect(summaryRequestOf(view, table.columns).totals).toEqual([])
      const asked = SummaryRequest.make({
        totals: [TotalRequest.make({ property: name, calculation: "Sum" })],
        coverage: []
      })
      const refused = yield* Effect.flip(source.summary(TableQuery.make({}), asked))
      expect(A.map(refused.reasons, (reason) => reason.type)).toEqual(["MetricNotAllowed"])
    })
  )
})

describe("a total drawn in its column's money", () => {
  const unitCost = O.getOrThrow(A.findFirst(table.columns, (column) => column.property.name === "unitCost"))
  const drawnText = (value: BigDecimal.BigDecimal) =>
    Drawn.$match(unitCost.drawTotal(value, "Decimal", O.none(), O.none(), reading), {
      Blank: () => "BLANK",
      Missing: () => "MISSING",
      Shown: ({ element }) => textOf(element),
      Mismatch: () => "MISMATCH",
      Refused: () => "REFUSED"
    })

  it("draws an average as money, in the cost's own decimals, as the cells above it are", () => {
    expect(drawnText(O.getOrThrow(BigDecimal.fromString("132.7742")))).toBe("$132.7742")
    expect(drawnText(O.getOrThrow(BigDecimal.fromString("26.4157")))).toBe("$26.4157")
    expect(drawnText(O.getOrThrow(BigDecimal.fromString("256.9")))).toBe("$256.90")
  })

  it("keeps the dollar sign and every digit of a total no cost holds (a median between two costs)", () => {
    expect(drawnText(O.getOrThrow(BigDecimal.fromString("0.00015")))).toBe("$0.00015")
  })

  layer(scratchItemsLayer)("over the messy sample", (it) => {
    it.effect(
      "draws the average of every row and of Supplies through the column, as money",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        RpcClientError.RpcClientError | QueryRefused,
        Internals | Scope.Scope
      > {
        const rows = yield* messyRows
        const source = TableSource.held(rows, metadata, options)
        const view = TableView.make({
          columns: [ColumnView.make({ property: PropertyApiName.make("unitCost"), total: O.some("Avg") })]
        })
        const averageOf = (where: typeof filters.supplies) =>
          Effect.map(source.summary(TableQuery.make({ where }), summaryRequestOf(view, table.columns)), (summary) =>
            A.map(summary.totals, (total) =>
              TotalValue.guards.Value(total.result) && BigDecimal.isBigDecimal(total.result.value)
                ? drawnText(total.result.value)
                : undefined
            )
          )
        expect([yield* averageOf(filters.all), yield* averageOf(filters.supplies)]).toEqual([
          ["$132.7742"],
          ["$26.4157"]
        ])
      })
    )
  })
})
