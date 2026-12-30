/**
 * The rejections of an upload that is not on its way: one that cancelling and staging share, and one that tells the
 * starter of an ended upload how it ended.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * No upload with this id is on its way for this member
 *
 * **Details**
 *
 * The upload was never begun, became an import, was cancelled, ended at its deadline, or is another member's or
 * another organization's. All are answered alike, so nothing stored is told to whoever names an id that is not
 * theirs. The person reads it in the words of a missing upload.
 *
 * @category errors
 */
export class NotUploading extends Domain.Rejection(
  "NotUploading",
  {},
  $I.named("NotUploading", {
    description: "No upload with this id is on its way for this member",
    httpApiStatus: 404
  })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"

  static readonly is = S.is(this)
}

/**
 * Finished: the upload became an import. Discarded: its starter cancelled it. Expired: it was left too long
 *
 * @see {@link UploadEnding.Encoded} for the input alternatives including `"Finished"` and `"Discarded"`
 * @category models
 */
export const UploadEnding = LiteralKit(["Finished", "Discarded", "Expired"]).pipe(
  $I.annotate("UploadEnding", {
    description:
      "Finished: the upload became an import. Discarded: its starter cancelled it. Expired: it was left too long"
  })
)
export type UploadEnding = typeof UploadEnding.Type
export declare namespace UploadEnding {
  /**
   * The `UploadEnding` shape as it is encoded.
   *
   * @see {@link UploadEnding} for the schema that distinguishes cases such as `"Finished"` and `"Discarded"`
   * @category models
   */
  export type Encoded = "Finished" | "Discarded" | "Expired"
}

/**
 * This member's upload has ended and is not begun again
 *
 * **Details**
 *
 * Only the member who began the upload, in the organization they began it in, is told how it ended. Anyone else who
 * names its id learns only that the id is taken.
 *
 * @category errors
 */
export class UploadEnded extends Domain.Rejection(
  "UploadEnded",
  { stands: UploadEnding.pipe(S.annotateKey({ description: "How the upload ended" })) },
  $I.named("UploadEnded", {
    description: "This member's upload has ended and is not begun again",
    httpApiStatus: 409
  })
) {
  /** A conflict: one Warn line naming who was refused what, with no stack. */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"

  static readonly is = S.is(this)
}
