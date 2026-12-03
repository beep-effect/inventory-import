/**
 * The email an account signs in with, which the session, a person and an admin's lookup all carry.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Email } from "@beep/schema/Email"

import { $AccessContractId } from "../internal/identity.ts"

// The identifier keeps the subject it had in SessionState.read.ts: the annotation reads "Session/SessionState".
const $I = $AccessContractId.create("Session/SessionState")

/**
 * The email an account signs in with: at most 254 characters, one `@`, no spaces. Compared whatever its case.
 *
 * @category schemas
 */
export const AccountEmail = S.String.check(S.isMaxLength(254)).pipe(
  $I.annoteSchema("AccountEmail", { description: "The email an account signs in with" }),
  S.decodeTo(Email)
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
