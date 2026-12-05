/**
 * An email as sign-up compares it: edges dropped and case folded.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Email } from "@beep/schema/Email"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/** The normalized email key used to decide account admission. */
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

/** The normalized email key accepted by the admission rule. */
export type SignUpEmail = typeof SignUpEmail.Type
/** The encoded value of `SignUpEmail`, written out: the email as it was typed. */
export declare namespace SignUpEmail {
  export type Encoded = string
}
