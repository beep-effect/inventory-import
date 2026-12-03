/**
 * An email as sign-up compares it: edges dropped and case folded.
 *
 * @packageDocumentation
 */

import { Email } from "@beep/schema/Email"

import { $AccessDomainId } from "../../internal/identity.ts"

// The identifiers keep the subject they had in SignUp.rules.ts: the annotations read "Session/SignUp".
const $I = $AccessDomainId.create("Session/SignUp")

/** The normalized email key used to decide account admission. */
export const SignUpEmail = Email.pipe(
  $I.annoteSchema("SignUpEmail", { description: "An email compared for sign-up, with edges dropped and case folded" })
)

/** The normalized email key accepted by the admission rule. */
export type SignUpEmail = typeof SignUpEmail.Type
/** The encoded value of `SignUpEmail`, written out: the email as it was typed. */
export declare namespace SignUpEmail {
  export type Encoded = string
}
