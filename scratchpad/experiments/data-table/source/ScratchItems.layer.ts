import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import { sampleItemsLayer } from "./SampleItems.layer.ts"
import { SampleItems } from "./SampleItems.service.ts"
import { ScratchItems } from "./ScratchItems.query.ts"

const handlers = ScratchItems.toLayer(
  Effect.map(SampleItems, (samples) =>
    Effect.fn("ScratchItems.read")(({ sample }, { after, take }) => {
      const rows = samples[sample]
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
      return Effect.succeed({ entries, cursor })
    })
  )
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
