import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"

import { itemsDerived } from "../ItemsDerived.data.ts"
import * as Filter from "../core/Filter/index.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { PropertyOrdering } from "../core/Ordering/Ordering.model.ts"
import { itemsMetadata, itemsSearch, itemsWords } from "../DataTable.data.tsx"
import type { ItemRow } from "../source/ItemsSource.service.ts"
import { ItemsSource } from "../source/ItemsSource.service.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../source/ScratchItems.layer.ts"
import { ItemSample } from "../source/ScratchItems.query.ts"
import { interpret } from "./Interpret.rules.ts"
import { TableQuery } from "./TableQuery.ts"
import { TableSource } from "./TableSource.ts"

const metadata = Result.getOrThrow(itemsMetadata)
const options = { locale: "en", search: itemsSearch, words: itemsWords }

const messyRows = Effect.flatMap(ScratchItemsApi.clientInProcess, (api) =>
  Effect.map(Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Messy })), A.map(itemsDerived.row))
)

// The held source provided under the items tag, the way the screen's atom provides it.
const throughTheTag = (rows: ReadonlyArray<ItemRow>, query: TableQuery) =>
  ItemsSource.use((source) => source.rows(query)).pipe(
    Effect.provideService(ItemsSource, ItemsSource.of(TableSource.held(rows, metadata, options)))
  )

layer(scratchItemsLayer)("the held table source", (it) => {
  it.effect(
    "gives through the items tag the rows the interpreter gives",
    Effect.fnUntraced(function* () {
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
    Effect.fnUntraced(function* () {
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
      expect([refused._tag, A.map(refused.reasons, (reason) => reason.type)]).toEqual([
        "QueryRefused",
        ["OperandUnreadable", "NotOrderable"]
      ])
    })
  )
})
