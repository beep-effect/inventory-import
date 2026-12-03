/**
 * The email an admin types to add a person, as the key an account is looked up by.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Email } from "@beep/schema/Email"

import { GeneratedEmail } from "../../internal/email.ts"
import { $AccessContractId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in People.payload.ts: the annotation reads "People/People".
const $I = $AccessContractId.create("People/People")

/**
 * What the email to find is, in words: the limit is checked after the trim, so the document's own `maxLength` cannot
 * state it, and the sentence does.
 */
export const emailDescription =
  "The email the person signed up with, whatever its case. Spaces around it are dropped; what is left is 1 to 254 characters"

/**
 * The email an admin types to add a person, as the lookup key: the kit's `Email`, so the spaces around it are dropped
 * and its letters lower-cased, because an account is found whatever the case it was typed in. The same value as an
 * `AccountEmail`; its limit is checked after the trim, by the kit, where `AccountEmail` checks the text as sent.
 *
 * @category schemas
 */
export const EmailToFind = S.String.pipe(
  S.decodeTo(Email),
  S.decodeTo(GeneratedEmail),
  $I.annoteSchema("EmailToFind", { description: emailDescription }),
  S.annotateEncoded({ description: emailDescription, examples: ["elena@sample-supply.test"] })
)

/**
 * The decoded value of `EmailToFind`.
 *
 * @category models
 */
export type EmailToFind = typeof EmailToFind.Type
/** The encoded value of `EmailToFind`, written out. */
export declare namespace EmailToFind {
  export type Encoded = string
}
