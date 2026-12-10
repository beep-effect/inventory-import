import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"

import { readerTags } from "@beep/locale/LocaleTag"
import * as Filter from "@beep/table-schema/FilterBehavior"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import { QueryRefused } from "@beep/table-schema/QueryRefused"
import { TableQuery } from "@beep/table-schema/TableQuery"
import type { Calculation, TableSummary } from "@beep/table-schema/Totals"
import { SummaryRequest, TotalRequest, TotalValue } from "@beep/table-schema/Totals"

import type { TableRows } from "@inventory/data-table/Interpret.rules"
import { interpret } from "@inventory/data-table/Interpret.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import { TableSource } from "@inventory/data-table/TableSource.rules"
import { ValueTypes } from "@inventory/data-table/ValueType.rules"

import { itemsMetadata, itemsSearch, readableItemCodes } from "../../DataTable.data.tsx"
import { itemsDerived } from "../../ItemsDerived.data.ts"
import { $I } from "../../internal/identity.ts"
import type { ItemRow } from "../../source/ItemsSource.service.ts"
import { ItemsSource } from "../../source/ItemsSource.service.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../../source/ScratchItems.layer.ts"
import { ItemSample } from "../../source/ScratchItems.query.ts"

const metadata = Result.getOrThrow(itemsMetadata)
const options = { locale: readerTags.english, search: itemsSearch, words: readableItemCodes }

const messyRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }).pipe(
    Stream.runCollect,
    Effect.map(A.map(itemsDerived.row))
  )
)

// The held source provided under the items tag, the way the screen's atom provides it.
const throughTheTag: {
  (query: TableQuery): (rows: ReadonlyArray<ItemRow>) => Effect.Effect<TableRows<ItemRow>, QueryRefused, never>
  (rows: ReadonlyArray<ItemRow>, query: TableQuery): Effect.Effect<TableRows<ItemRow>, QueryRefused, never>
} = dual(2, (rows: ReadonlyArray<ItemRow>, query: TableQuery) =>
  ItemsSource.use((source) => source.rows(query)).pipe(
    Effect.provideService(ItemsSource, ItemsSource.of(TableSource.held(rows, metadata, options)))
  )
)

layer(scratchItemsLayer)("the held table source", (it) => {
  it.effect(
    "gives through the items tag the rows the interpreter gives",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | QueryRefused,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const query = TableQuery.make({
        where: O.some(Filter.every([Filter.eq("category", "Supplies"), Filter.lt("quantityOnHand", 500)]))
      })
      const found = yield* throughTheTag(rows, query)
      expect(found).toEqual(Result.getOrThrow(interpret(query, rows, metadata, options)))
      expect([found.matching, found.held, A.map(A.take(found.rows, 1), (row) => row.sku)]).toEqual([
        13,
        155,
        ["RTN-7687"]
      ])
    })
  )

  it.effect(
    "fails a refused query in the error channel, with every reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RpcClientError.RpcClientError | TableRows<ItemRow>,
      Internals | Scope.Scope
    > {
      const rows = yield* messyRows
      const refused = yield* Effect.flip(
        throughTheTag(
          rows,
          TableQuery.make({
            where: O.some(Filter.eq("quantityOnHand", 21.5)),
            orderBy: [PropertyOrdering.make({ property: PropertyApiName.make("tags") })]
          })
        )
      )
      assertTrue(S.is(QueryRefused)(refused))
      expect(A.map(refused.reasons, (reason) => reason.type)).toEqual(["OperandUnreadable", "NotOrderable"])
    })
  )
})

// A list of whole numbers: the port's `metricsFor` reads it by its element, but a list is summed by nothing.
class Scored extends S.Opaque<Scored, { readonly brand: unique symbol }>()(
  S.Struct({ key: S.String, scores: S.Array(S.Int) }).pipe(
    $I.annotate("Scored", { description: "A row with whole-number scores" })
  )
) {}
const scoredMetadata = Result.getOrThrow(
  Metadata.fromSchema(Scored, ValueTypes.empty, { primaryKey: "key", titleProperty: "key" })
)

layer(scratchItemsLayer)("a summary of a list of numbers", (it) => {
  it.effect(
    "refuses Sum, Average, Min, Max and the median by the column's own type, and counts Filled and Distinct",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableSummary | QueryRefused> {
      const source = TableSource.held(
        [Scored.make({ key: "a", scores: [1, 2] }), Scored.make({ key: "b", scores: [3] })],
        scoredMetadata,
        { locale: readerTags.english, search: [] }
      )
      const scores = PropertyApiName.make("scores")
      const ask = (calculation: Calculation) =>
        source.summary(
          TableQuery.empty,
          SummaryRequest.make({ totals: [TotalRequest.make({ property: scores, calculation })], coverage: [] })
        )
      for (const calculation of ["Sum", "Avg", "Min", "Max", "Median"] as const) {
        const refused = yield* Effect.flip(ask(calculation))
        expect(A.map(refused.reasons, (reason) => reason.type)).toEqual(["MetricNotAllowed"])
      }
      const filled = yield* ask("Filled")
      expect(A.map(filled.totals, (total) => TotalValue.guards.Counted(total.result))).toEqual([true])
      const distinct = yield* ask("ExactDistinct")
      expect(A.map(distinct.totals, (total) => total.result)).toEqual([
        TotalValue.cases.Counted.make({ count: 3, of: O.none() })
      ])
    })
  )
})
