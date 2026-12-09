/**
 * The rejection both the allowance's command and its view return.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"

/**
 * No allowance with this id is in the person's organization
 *
 * **Details**
 *
 * No allowance with this id is in the person's organization: a take from another organization's allowance, or a read
 * of its count, answered as not found, as the catalog answers another organization's import (`ImportNotFound`). The
 * site's Worker always names the actor's own organization, so only a bug there reaches this, and it has no sentence of
 * its own: with no `reason`, `sayError` says it in its words for an error that carries none.
 *
 * @category errors
 */
export class AllowanceNotFound extends Domain.Rejection(
  "AllowanceNotFound",
  {},
  $I.named("AllowanceNotFound", {
    description: "No allowance with this id is in the person's organization",
    httpApiStatus: 404
  })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack. A field, not a
   * getter: the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"

  static readonly is = S.is(this)
}
