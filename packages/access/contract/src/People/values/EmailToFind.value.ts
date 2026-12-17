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
 * The description of {@link EmailToFind} explains that the length limit applies after trimming.
 * The document's `maxLength` alone cannot express that rule.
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
 * The lookup trims the address an admin types and lowercases it before decoding it as an {@link AccountEmail}.
 *
 * @see {@link EmailToFind.Encoded} for the submitted text before normalization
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
   * @see {@link EmailToFind} for the schema that trims and lowercases the lookup address
   * @category models
   */
  export type Encoded = string
}
