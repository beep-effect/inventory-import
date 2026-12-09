/**
 * The rejection several commands of the item return.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"

/**
 * No item is stored under this key in the sender's organization
 *
 * **Details**
 *
 * A replace found no item stored under the key (never created, or removed by a take-back), or the key names another
 * organization, whatever the command. A restore or a removal of an item that is not stored is not refused: it is
 * accepted and answers `Kept`. Both are answered alike, and before any state is told, so nothing stored is told to whoever names a
 * key that is not theirs. Only the server sends an item's commands, so no person reads it and it carries no sentence.
 *
 * @category errors
 */
export class ItemNotFound extends Domain.Rejection(
  "ItemNotFound",
  {},
  $I.named("ItemNotFound", {
    description: "No item is stored under this key in the sender's organization",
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
