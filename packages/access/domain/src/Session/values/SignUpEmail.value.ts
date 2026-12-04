/**
 * An email as sign-up compares it: edges dropped and case folded.
 *
 * @packageDocumentation
 */

import { Email } from "@beep/schema/Email"

import { $I } from "../../internal/identity.ts"

/**
 * An email compared for sign-up, with edges dropped and case folded
 *
 * **Details**
 *
 * The normalized email key used to decide account admission.
 *
 * @category models
 */
export const SignUpEmail = Email.pipe(
  $I.annotate("SignUpEmail", { description: "An email compared for sign-up, with edges dropped and case folded" })
)

/** The normalized email key accepted by the admission rule. */
export type SignUpEmail = typeof SignUpEmail.Type
/** The encoded value of `SignUpEmail`, written out: the email as it was typed. */
export declare namespace SignUpEmail {
  export type Encoded = string
}
