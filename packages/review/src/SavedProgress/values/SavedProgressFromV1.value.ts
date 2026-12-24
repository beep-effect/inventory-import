/**
 * Saved progress version 1 kept, read as version 2: version 1 kept the review's decisions and their undo history
 * beside the rest, and version 2 reads them from the server. Everything else the person did (the step, the chosen
 * file, the unticked fix groups, the counts, when it was saved) is kept. It is only ever read; progress is written as
 * version 2.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { $I } from "../../internal/identity.ts"
import type { ProgressStep } from "./ProgressStep.value.ts"
import { SavedProgress } from "./SavedProgress.value.ts"
import type { StoredFile } from "./StoredFile.value.ts"
import type { UntickedRows } from "./UntickedRows.value.ts"

// Version 1 is version 2's shape with its own number and the review's decisions beside it. The decisions are read and
// left out, so whatever shape they had, the rest is never lost to them.
class SavedProgressV1 extends S.Opaque<SavedProgressV1, { readonly brand: unique symbol }>()(
  S.Struct({
    ...SavedProgress.fields,
    version: S.tag(1),
    review: S.Unknown.pipe(
      S.annotateKey({ description: "The decisions and their history version 1 kept; read and left out" }),
      S.optionalKey
    )
  }).pipe($I.annotate("SavedProgressV1", { description: "Saved progress as version 1 kept it, decisions and all" }))
) {}

/** Version 1 as version 2: every field kept but the decisions, which the server holds. */
const fromV1 = (old: SavedProgressV1): SavedProgress =>
  SavedProgress.make({
    step: old.step,
    file: old.file,
    unticked: old.unticked,
    decided: old.decided,
    needed: old.needed,
    savedAt: old.savedAt
  })

/**
 * Saved progress version 1 read as version 2
 *
 * **Details**
 *
 * The review's decisions version 1 kept are left out; the rest is kept. Progress is written as version 2 only.
 *
 * @see {@link SavedProgressFromV1.Encoded} for fields such as `version` and `step`
 * @see {@link SavedProgress} for the current format for saved progress
 * @category models
 */
export const SavedProgressFromV1 = SavedProgressV1.pipe(
  S.decodeTo(S.toType(SavedProgress), {
    decode: SchemaGetter.transform(fromV1),
    encode: SchemaGetter.forbidden(() => "Saved progress is written as version 2, never as version 1")
  }),
  $I.annotate("SavedProgressFromV1", { description: "Saved progress version 1 read as version 2" })
)

export type SavedProgressFromV1 = typeof SavedProgressFromV1.Type

export declare namespace SavedProgressFromV1 {
  /**
   * Saved progress as version 1 stored it, with the review's decisions in it.
   *
   * @see {@link SavedProgressFromV1} for the schema that checks fields such as `version` and `step`
   * @category models
   */
  export interface Encoded {
    readonly version: 1
    readonly step: ProgressStep.Encoded
    readonly file: StoredFile.Encoded | null
    readonly review?: unknown
    readonly unticked?: UntickedRows.Encoded
    readonly decided: number
    readonly needed: number
    readonly savedAt: string
  }
}
