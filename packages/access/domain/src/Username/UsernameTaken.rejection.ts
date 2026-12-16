/**
 * Another account holds the requested sign-in name.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"

/**
 * Another account holds the requested sign-in name
 *
 * @category errors
 */
export class UsernameTaken extends Domain.Rejection(
  "UsernameTaken",
  {},
  $I.named("UsernameTaken", { description: "Another account holds the requested sign-in name" })
) {
  static readonly is = S.is(this)
}
