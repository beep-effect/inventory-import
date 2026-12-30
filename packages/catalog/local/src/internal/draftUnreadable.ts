/**
 * The one failure of a read that is about the rows and not about the engine. The rows stay as they are.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./identity.ts"

/**
 * The stored draft is damaged
 *
 * **Details**
 *
 * A piece, a press or a delivery is missing or cannot be decoded. It names no value, because the rows are the person's
 * own.
 *
 * @see {@link DraftUnreadable.Encoded} for the shape without its class
 * @category errors
 */
export class DraftUnreadable extends S.TaggedError<DraftUnreadable, { readonly brand: unique symbol }>(
  $I.id("DraftUnreadable")
)("DraftUnreadable", {}, { description: "The stored draft is damaged" }) {
  /** Whether a value is this failure. */
  static readonly is = S.is(this)
}
export declare namespace DraftUnreadable {
  /**
   * The `DraftUnreadable` shape as it is encoded.
   *
   * @see {@link DraftUnreadable} for the error itself
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DraftUnreadable"
  }
}
