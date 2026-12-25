/**
 * What the catalog's model answers once a press of Confirm may be written to today's tables. The one thing not to
 * break: the stored items the press replaces are named as they were when its plan was staged, never as they are read
 * later, so an edit made since the person looked is kept.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { StagedReplacement } from "../../Confirm/values/StagedReplacement.value.ts"
import { $I } from "../../internal/identity.ts"
import { LineKept } from "./LineKept.value.ts"

/**
 * A press that may be written: where its Activity line is kept, and the stored items it was staged to replace
 *
 * **Details**
 *
 * `replacements` is none where no plan was staged for the press, as on a server that runs no model: the items are then
 * those the write's own review read.
 *
 * @see {@link ConfirmTaken.Encoded} for the fields `line` and `replacements`
 * @category models
 */
export class ConfirmTaken extends S.Opaque<ConfirmTaken, { readonly brand: unique symbol }>()(
  S.Struct({
    line: LineKept.pipe(S.annotateKey({ description: "Where the confirm's Activity line is kept" })),
    replacements: StagedReplacement.pipe(
      S.Array,
      S.OptionFromNullOr,
      S.annotateKey({
        description: "The stored items the press replaces, as its plan was staged with them; none where none was staged"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("ConfirmTaken", {
      description:
        "A press that may be written: where its Activity line is kept, and the stored items it was staged to replace"
    })
  )
) {}

export declare namespace ConfirmTaken {
  /**
   * The `ConfirmTaken` shape as it is encoded.
   *
   * @see {@link ConfirmTaken} for the schema that checks the fields `line` and `replacements`
   * @category models
   */
  export interface Encoded {
    readonly line: LineKept.Encoded
    readonly replacements: ReadonlyArray<StagedReplacement.Encoded> | null
  }
}
