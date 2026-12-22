/**
 * The refusal of `AdminSession`: the signed-in account is not one of the stage's operators.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * The signed-in account is not one of the stage's operators
 *
 * **Details**
 *
 * An account off the operator list, a session marked as an operator acting as a member, and an operator whose email is
 * not verified are all refused alike, before any command is decided.
 *
 * @category errors
 */
export class NotAnOperator extends Domain.Rejection(
  "NotAnOperator",
  {},
  $I.named("NotAnOperator", {
    description: "The signed-in account is not one of the stage's operators",
    httpApiStatus: 403
  })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"

  /** Decode the wire value carried by a rejected admin call. */
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)

  /** Read the refusal printed as JSON by the generated admin command. */
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
  )
}
