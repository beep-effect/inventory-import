/**
 * What the catalog's model answers once it has taken a press of Confirm. The one thing not to break: the stored items
 * the press replaces are named as they were when its plan was staged, never as they are read later, so an edit made
 * since the person looked is kept.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ConfirmReplacement } from "../../Confirm/values/ConfirmReplacement.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * A press the model took: the stored items it was staged to replace
 *
 * **Details**
 *
 * `replacements` is empty for a press that replaces nothing.
 *
 * @see {@link ConfirmTaken.Encoded} for the `replacements` field
 * @category models
 */
export class ConfirmTaken extends S.Opaque<ConfirmTaken, { readonly brand: unique symbol }>()(
  S.Struct({
    replacements: ConfirmReplacement.pipe(
      S.Array,
      S.annotateKey({ description: "The stored items the press replaces, as its plan was staged with them" })
    )
  }).pipe(
    $I.annotate("ConfirmTaken", {
      description: "A press the model took: the stored items it was staged to replace"
    })
  )
) {}

export declare namespace ConfirmTaken {
  /**
   * The `ConfirmTaken` shape as it is encoded.
   *
   * @see {@link ConfirmTaken} for the schema that checks the `replacements` field
   * @category models
   */
  export interface Encoded {
    readonly replacements: ReadonlyArray<ConfirmReplacement.Encoded>
  }
}
