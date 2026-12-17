/**
 * Which page of the caller's own proposals to read.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Which page of the caller's own proposals to read.
 *
 * **Details**
 *
 * With no `after`, the first page; with the cursor a page answered, the page after it.
 *
 * @see {@link ListMyProposalsInput.Encoded} for the cursor on the wire.
 * @category models
 */
export class ListMyProposalsInput extends S.Opaque<ListMyProposalsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    after: S.NonEmptyString.annotateKey({ description: "Cursor of the page read before this one." }).pipe(
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("ListMyProposalsInput", { description: "Which page of the caller's own proposals to read." }))
) {}
export declare namespace ListMyProposalsInput {
  /**
   * The encoded form of ListMyProposalsInput.
   *
   * @see {@link ListMyProposalsInput} for reading the cursor as an option.
   * @category models
   */
  export interface Encoded {
    readonly after?: string
  }
}
