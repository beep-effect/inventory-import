/**
 * Why a begin is refused although its file could be staged.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * The upload key already belongs to another start, so nothing was begun
 *
 * **Details**
 *
 * The same member sent this key before with another file name, heading, note or count. Nothing of the first upload is
 * told or changed.
 *
 * @see {@link UploadKeyReused.Encoded} for the `_tag` field
 * @category errors
 */
export class UploadKeyReused extends S.TaggedError<UploadKeyReused, { readonly brand: unique symbol }>(
  $I.id("UploadKeyReused")
)(
  "UploadKeyReused",
  {},
  { description: "The upload key already belongs to another start, so nothing was begun", httpApiStatus: 409 }
) {
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}
export declare namespace UploadKeyReused {
  /**
   * `UploadKeyReused` on the wire.
   *
   * @see {@link UploadKeyReused} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UploadKeyReused"
  }
}
