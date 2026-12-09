/**
 * The email an admin types to add a person, as the key an account is looked up by.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { AccountEmail } from "../../values/AccountEmail.value.ts"

/**
 * What the email to find is, in words: the limit is checked after the trim, so the document's own `maxLength` cannot
 * state it, and the sentence does.
 *
 * @category constants
 */
export const emailDescription =
  "The email the person signed up with, whatever its case. Spaces around it are dropped; what is left is 1 to 254 characters"

/**
 * The email the person signed up with, whatever its case. Spaces around it are dropped; what is left is 1 to 254 characters
 *
 * **Details**
 *
 * The email an admin types to add a person, as the lookup key: the spaces around it dropped and its letters
 * lower-cased, because an account is found whatever the case it was typed in.
 *
 * @category models
 */
export const EmailToFind = S.Trim.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(AccountEmail),
  $I.annotate("EmailToFind", {
    description:
      "The email the person signed up with, whatever its case. Spaces around it are dropped; what is left is 1 to 254 characters"
  }),
  S.annotateEncoded({ description: emailDescription, examples: ["elena@sample-supply.test"] }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    decodeResult: S.decodeResult(schema)
  }))
)

export type EmailToFind = typeof EmailToFind.Type
export declare namespace EmailToFind {
  /**
   * The submitted email text before the lookup normalizes it.
   *
   * @category models
   */
  export type Encoded = string
}
