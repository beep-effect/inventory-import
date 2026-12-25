/**
 * What the catalog's model answers once a press of Confirm may be written to today's tables. The one thing not to
 * break: the stored items the press replaces are named as they were when its plan was staged, never as they are read
 * later, so an edit made since the person looked is kept.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ConfirmReplacement } from "../../Confirm/values/ConfirmReplacement.value.ts"
import { $I } from "../../internal/identity.ts"
import { LineKept } from "./LineKept.value.ts"

/**
 * A press that may be written: where its Activity line is kept, and the stored items it was staged to replace
 *
 * **Details**
 *
 * `replacements` is empty for a press that replaces nothing. On a server that runs no model no plan is staged, and they
 * are the items the write's own review read.
 *
 * @see {@link ConfirmTaken.Encoded} for the fields `line` and `replacements`
 * @category models
 */
export class ConfirmTaken extends S.Opaque<ConfirmTaken, { readonly brand: unique symbol }>()(
  S.Struct({
    line: LineKept.pipe(S.annotateKey({ description: "Where the confirm's Activity line is kept" })),
    replacements: ConfirmReplacement.pipe(
      S.Array,
      S.annotateKey({ description: "The stored items the press replaces, as its plan was staged with them" })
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
    readonly replacements: ReadonlyArray<ConfirmReplacement.Encoded>
  }
}
