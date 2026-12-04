/** The sample selection and the rows read from the hosted scratch query. */
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"
import * as Atom from "effect/reactivity/Atom"

import { ScratchItemsApi, scratchItemsLayer } from "./source/ScratchItems.layer.ts"
import { ItemSample } from "./source/ScratchItems.query.ts"

/** The sample the screen reads, initially the messy file. */
export const selectedSample = Atom.make<ItemSample>(ItemSample.Enum.Messy)

const runtime = Atom.runtime(scratchItemsLayer)

/** Collect every query page so the row count covers the selected file. */
export const sampleRows = runtime.atom((get) => {
  const sample = get(selectedSample)
  return ScratchItemsApi.clientInProcess.pipe(
    Effect.flatMap((client) => Stream.runCollect(client.ScratchItems.entries({ sample })))
  )
})
