/**
 * The email an account signs in with, which the session, a person and an admin's lookup all carry.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Email } from "@beep/schema/Email"

import { $I } from "../internal/identity.ts"

/**
 * The email an account signs in with
 *
 * **Details**
 *
 * The email an account signs in with: at most 254 characters, one `@`, no spaces. Compared whatever its case.
 *
 * @category models
 */
export const AccountEmail = S.String.check(S.isMaxLength(254)).pipe(
  S.decodeTo(Email),
  $I.annotate("AccountEmail", { description: "The email an account signs in with" }),
  S.annotateEncoded($I.named("AccountEmail", { description: "The email an account signs in with" }))
)

/**
 * The decoded value of `AccountEmail`.
 *
 * @category models
 */
export type AccountEmail = typeof AccountEmail.Type
/** The encoded value of `AccountEmail`, written out. */
export declare namespace AccountEmail {
  export type Encoded = string
}
