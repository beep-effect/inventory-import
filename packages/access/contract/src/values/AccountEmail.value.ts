/**
 * The email an account signs in with, which the session, a person and an admin's lookup all carry: the kit's `Email`,
 * held as a `Redacted` and sent as the plain text it always was. The one thing not to break is the wire: the text
 * and the API document are what they were while the email was a plain string.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Email } from "@beep/schema/Email"

import { GeneratedEmail } from "../internal/email.ts"
import { $AccessContractId } from "../internal/identity.ts"

// The identifier keeps the subject it had in SessionState.read.ts: the annotation reads "Session/SessionState".
const $I = $AccessContractId.create("Session/SessionState")

const description = "The email an account signs in with"

/**
 * The email an account signs in with, by the kit's rule: spaces around it dropped, lower case, an address with a dot
 * after its `@`, at most 254 characters. A `Redacted`, so a log, a span or a failure prints `<redacted:Email>`; it is
 * opened only where a screen shows it, where SQL binds it and where a sentence for the person names it. Two are the
 * same email exactly when `Equal.equals` says so, since the text inside is already normalized.
 *
 * The encoded side keeps the document's component as it was: its identifier, title and description, and the limit
 * of 254 characters, which is checked on the text as sent.
 *
 * @category schemas
 */
export const AccountEmail = S.String.check(S.isMaxLength(254)).pipe(
  S.decodeTo(Email),
  S.decodeTo(GeneratedEmail),
  $I.annoteSchema("AccountEmail", { description }),
  S.annotateEncoded({ identifier: $I.make("AccountEmail"), title: "AccountEmail", description })
)

/**
 * The decoded value of `AccountEmail`: the kit's `Email`.
 *
 * @category models
 */
export type AccountEmail = typeof AccountEmail.Type
/** The encoded value of `AccountEmail`, written out. */
export declare namespace AccountEmail {
  export type Encoded = string
}

/**
 * `AccountEmail` as a struct's field, with the field's description on both sides: a key annotation reaches only the
 * decoded side of a schema that transforms, and the API document is written from the encoded side, so the same words
 * are put on each, as `nullAsNone` does.
 *
 * @example
 * S.Struct({ email: accountEmailField("The email of the signed-in account") })
 *
 * @category combinators
 */
export const accountEmailField = (description: string) =>
  AccountEmail.pipe(S.flip, S.annotateKey({ description }), S.flip, S.annotateKey({ description }))
