/**
 * The account setting has changed since it was read.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"

/**
 * The account setting has changed since it was read
 *
 * @category errors
 */
export class UsernameChanged extends Domain.Rejection(
  "UsernameChanged",
  {},
  $I.named("UsernameChanged", { description: "The account setting has changed since it was read" })
) {
  static readonly is = S.is(this)
}
