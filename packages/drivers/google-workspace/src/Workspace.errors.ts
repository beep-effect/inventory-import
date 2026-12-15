/**
 * Safe failures carry neither provider responses nor request details.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A page could not be verified
 *
 * **Details**
 *
 * The caller must keep the last acknowledged position on failure.
 * @category errors
 */
export class ReadFailed extends S.TaggedError<ReadFailed, { readonly brand: unique symbol }>($I.id("ReadFailed"))(
  "ReadFailed",
  {
    scopeMismatch: S.Boolean.pipe(
      S.annotateKey({ description: "The position belongs to another connection, folder or user" })
    ),
    retryable: S.Boolean.pipe(
      S.annotateKey({ description: "A temporary failure or concurrent edit allows another attempt" })
    )
  },
  { description: "A page could not be verified" }
) {
  static readonly is = S.is(this)
}

export declare namespace ReadFailed {
  /** Public failure details.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ReadFailed"
    readonly scopeMismatch: boolean
    readonly retryable: boolean
  }
}
