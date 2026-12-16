/**
 * An email as sign-up compares it: edges dropped and case folded.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Email } from "@beep/schema/Email"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * An email compared for sign-up, with edges dropped and case folded
 *
 * **Details**
 *
 * The normalized email key used to decide account admission.
 *
 * @see {@link SignUpEmail.Encoded} for the address before trimming and case folding
 * @category models
 */
export const SignUpEmail = Email.pipe(
  $I.annotate("SignUpEmail", { description: "An email compared for sign-up, with edges dropped and case folded" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    decodeResult: S.decodeResult(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema),
    is: S.is(schema)
  }))
)

export type SignUpEmail = typeof SignUpEmail.Type
export declare namespace SignUpEmail {
  /**
   * The email as typed before it is normalized for the admission check.
   *
   * @see {@link SignUpEmail} for the normalization used to compare sign-up addresses
   * @category models
   */
  export type Encoded = string
}
