/**
 * A directory change the current admin could not act on.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import { Sentence } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"

/**
 * A directory review action was refused
 *
 * @see {@link DirectoryChangeRefused.Encoded} for the refusal and its reason as the server sends them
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
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)

  /** A conflict with the change as stored: one Warn line naming what was refused, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }
}

export declare namespace DirectoryChangeRefused {
  /** The refusal sent to the People page.
   *
   * @see {@link DirectoryChangeRefused} for the schema that reads it back into the error with its sentence
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DirectoryChangeRefused"
    readonly reason: Sentence.Encoded
  }
}
