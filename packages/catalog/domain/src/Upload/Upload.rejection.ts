/**
 * The rejection two commands of an upload return: cancelling it and staging its file.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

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
