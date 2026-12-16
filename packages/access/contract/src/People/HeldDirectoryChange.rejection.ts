/**
 * A directory change the current admin could not act on.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Sentence } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"

/** A requested directory review action was refused.
 *
 * @category errors
 */
export class DirectoryChangeRefused extends S.TaggedError<DirectoryChangeRefused, { readonly brand: unique symbol }>(
  $I.id("DirectoryChangeRefused")
)(
  "DirectoryChangeRefused",
  { reason: Sentence.pipe(S.annotateKey({ description: "Why the review action was refused" })) },
  { description: "A directory review action was refused", httpApiStatus: 409 }
) {
  static readonly is = S.is(this)
}

export declare namespace DirectoryChangeRefused {
  /** The refusal sent to the People page.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DirectoryChangeRefused"
    readonly reason: Sentence.Encoded
  }
}
