/**
 * `DraftRecord` in memory, over one draft that a test holds and may add choices to. Each change is one step from a
 * state to the next, as it is one transaction in the browser's database.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import type { DraftRecordShape, KeptDraft } from "./draftRecord.ts"
import { DraftRecord } from "./draftRecord.ts"

/**
 * A record of the draft in `ref`.
 *
 * @category layers
 */
export const draftRecordMemory = (ref: Ref.Ref<KeptDraft>): Layer.Layer<DraftRecord> =>
  Layer.sync(DraftRecord, () => {
    const read: DraftRecordShape["read"] = (draftId) =>
      Effect.map(
        Ref.get(ref),
        O.liftPredicate(({ draft }) => draft.draftId === draftId)
      )
    const change: DraftRecordShape["change"] = ({ draftId, step }) =>
      Ref.update(ref, (held) => (held.draft.draftId === draftId ? { ...held, draft: step(held.draft) } : held))
    return DraftRecord.of({ read, change })
  })
