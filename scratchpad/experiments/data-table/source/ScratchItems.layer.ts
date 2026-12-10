/**
 * The local item source that reads rows held by the scratch table.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as SubscriptionRef from "effect/SubscriptionRef"

import * as Domain from "@alchemy.run/domain"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { HeldItems, heldItemsLayer } from "./HeldItems.service.ts"
import { sampleItemsLayer } from "./SampleItems.layer.ts"
import { ScratchItems } from "./ScratchItems.query.ts"

const handlers = ScratchItems.toLayer(
  Effect.gen(function* () {
    const store = yield* HeldItems
    return Effect.fn("ScratchItems.read")(function* (
      { sample },
      { after, take }
    ): Effect.fn.Return<{ readonly entries: ReadonlyArray<StoredItem>; readonly cursor: string | null }> {
      // Each page reads the store as it is now, so a saved edit is what the next read serves.
      const rows = (yield* SubscriptionRef.get(store))[sample]
      const remaining = O.match(O.fromUndefinedOr(after), {
        onNone: () => rows,
        onSome: (cursor) =>
          A.findFirstIndex(rows, (row) => row.id === cursor).pipe(
            O.match({
              onNone: A.empty<(typeof rows)[number]>,
              onSome: (index) => A.drop(rows, index + 1)
            })
          )
      })
      const entries = A.take(remaining, take)
      const cursor =
        entries.length < remaining.length && A.isReadonlyArrayNonEmpty(entries) ? A.lastNonEmpty(entries).id : null
      return { entries, cursor }
    })
  })
)

class ScratchItemsModel extends Domain.Model(
  "ScratchItemsModel",
  { aggregates: [], queries: [ScratchItems] },
  { description: "The data-table experiment's in-memory read model" }
) {}

/** The in-process API that reads inventory sample pages from the scratch model. */
export class ScratchItemsApi extends Domain.Api(
  "ScratchItemsApi",
  { model: ScratchItemsModel },
  { description: "Reads the scratch model's inventory sample rows" }
) {}

/**
 * The scratch model hosted in memory over the one store of the samples' items, loaded by the import review. The store
 * is provided beside the API, so the write service and the query share it for the page's life.
 */
export const scratchItemsLayer = ScratchItemsModel.layer(handlers).pipe(
  Layer.provide(Domain.InMemory),
  Layer.provideMerge(heldItemsLayer),
  Layer.provide(sampleItemsLayer)
)
