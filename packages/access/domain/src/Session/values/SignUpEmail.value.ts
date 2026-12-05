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

export type SignUpEmail = typeof SignUpEmail.Type
export declare namespace SignUpEmail {
  /**
   * The email as typed before it is normalized for the admission check.
   *
   * @category models
   */
  export type Encoded = string
}
