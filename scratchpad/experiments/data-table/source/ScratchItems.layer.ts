/**
 * The local item source that reads rows held by the scratch table.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { longCopies, repeatSample } from "./LongSample.rules.ts"
import { sampleItemsLayer } from "./SampleItems.layer.ts"
import { SampleItems } from "./SampleItems.service.ts"
import { ItemSample, ScratchItems } from "./ScratchItems.query.ts"

const handlers = ScratchItems.toLayer(
  Effect.gen(function* () {
    const samples = yield* SampleItems
    // The long sample is made the first time it is read, so the two files' load is what it was.
    const long = yield* Effect.cached(Effect.sync(() => repeatSample(samples.Messy, longCopies)))
    const rowsOf = (sample: ItemSample) =>
      ItemSample.match(sample, {
        Messy: () => Effect.succeed(samples.Messy),
        Clean: () => Effect.succeed(samples.Clean),
        Long: () => long
      })
    return Effect.fn("ScratchItems.read")(function* (
      { sample },
      { after, take }
    ): Effect.fn.Return<{ readonly entries: ReadonlyArray<StoredItem>; readonly cursor: string | null }> {
      const rows = yield* rowsOf(sample)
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

/** The scratch model hosted in memory, with the sample rows loaded by the import review. */
export const scratchItemsLayer = ScratchItemsModel.layer(handlers).pipe(
  Layer.provide(Domain.InMemory),
  Layer.provide(sampleItemsLayer)
)
