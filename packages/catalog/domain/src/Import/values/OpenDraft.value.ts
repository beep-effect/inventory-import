/**
 * An open import as the first screen's list reads it: the stored draft, and whether it still has items.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Draft } from "./Draft.value.ts"

/**
 * An open import in the list, with whether an item it created is stored
 *
 * **Details**
 *
 * An import is open again after a take-back or once a person finishes the rows it left out, so an open one can have
 * items in the system. The list reads that with the draft, in one statement.
 *
 * @see {@link OpenDraft.Encoded} for the `draft` and `itemsStored` fields
 * @category models
 */
export class OpenDraft extends S.Opaque<OpenDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: Draft,
    itemsStored: S.Boolean.annotateKey({
      description: "Whether an item this import created is stored now, read from the items themselves"
    })
  }).pipe(
    $I.annotate("OpenDraft", {
      description: "An open import in the list, with whether an item it created is stored"
    })
  )
) {}
export declare namespace OpenDraft {
  /**
   * The `OpenDraft` shape as it is encoded.
   *
   * @see {@link OpenDraft} for the schema that checks the `draft` and `itemsStored` fields
   * @category models
   */
  export interface Encoded {
    readonly draft: Draft.Encoded
    readonly itemsStored: boolean
  }
}
