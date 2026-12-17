/**
 * The email an account signs in with, which the session, a person and an admin's lookup all carry.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Email } from "@beep/schema/Email"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * The email an account signs in with
 *
 * **Details**
 *
 * The email an account signs in with: at most 254 characters, one `@`, no spaces. Compared whatever its case.
 *
 * @see {@link AccountEmail.Encoded} for the address before decoding
 * @category models
 */
export const AccountEmail = S.String.check(S.isMaxLength(254)).pipe(
  S.decodeTo(Email),
  $I.annotate("AccountEmail", { description: "The email an account signs in with" }),
  S.annotateEncoded($I.named("AccountEmail", { description: "The email an account signs in with" })),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    decodeResult: S.decodeResult(schema)
  }))
)

export type AccountEmail = typeof AccountEmail.Type
export declare namespace AccountEmail {
  /**
   * The account email address as plain text at the contract boundary.
   *
   * @see {@link AccountEmail} for the schema that checks the sign-in address
   * @category models
   */
  export type Encoded = string
}
