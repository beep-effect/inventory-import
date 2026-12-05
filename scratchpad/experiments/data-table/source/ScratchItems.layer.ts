import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as SubscriptionRef from "effect/SubscriptionRef"

import * as Domain from "@alchemy.run/domain"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { HeldItems, heldItemsLayer } from "./HeldItems.service.ts"
import { longCopies, repeatSample } from "./LongSample.rules.ts"
import { sampleItemsLayer } from "./SampleItems.layer.ts"
import { ItemSample, ScratchItems } from "./ScratchItems.query.ts"

const handlers = ScratchItems.toLayer(
  Effect.gen(function* () {
    const store = yield* HeldItems
    // The long sample is made the first time it is read, and again only when the messy items it repeats have changed,
    // so the two files' load is what it was.
    const longMemo = yield* Ref.make(
      O.none<{ readonly from: ReadonlyArray<StoredItem>; readonly long: ReadonlyArray<StoredItem> }>()
    )
    const longOf = Effect.fnUntraced(function* (messy: ReadonlyArray<StoredItem>) {
      const last = yield* Ref.get(longMemo)
      const memo = O.filter(last, ({ from }) => from === messy)
      if (O.isSome(memo)) return memo.value.long
      const long = repeatSample(messy, longCopies)
      yield* Ref.set(longMemo, O.some({ from: messy, long }))
      return long
    })
    // Each page reads the store as it is now, so a saved edit is what the next read serves.
    const rowsOf = Effect.fnUntraced(function* (sample: ItemSample) {
      const held = yield* SubscriptionRef.get(store)
      return yield* ItemSample.match(sample, {
        Messy: () => Effect.succeed(held.Messy),
        Clean: () => Effect.succeed(held.Clean),
        Long: () => longOf(held.Messy)
      })
    })
    return Effect.fn("ScratchItems.read")(function* ({ sample }, { after, take }) {
      const rows = yield* rowsOf(sample)
      const start =
        after === undefined
          ? 0
          : A.findFirstIndex(rows, (row) => row.id === after).pipe(
              O.map((index) => index + 1),
              O.getOrElse(() => rows.length)
            )
      const entries = A.take(A.drop(rows, start), take)
      const cursor =
        start + entries.length < rows.length && A.isReadonlyArrayNonEmpty(entries) ? A.lastNonEmpty(entries).id : null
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
