/**
 * Which way of signing in the sign-in page shows: the password form with its alternatives, or one other way at a time.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Which way of signing in the sign-in page shows
 *
 * **Details**
 *
 * The password form with the other ways under it, or one of the ways reached from it: an email sign-in code, a work
 * account (single sign-on), a password reset, verifying an address, a handoff code, or the second factor a correct
 * password led to. Only one is open at a time.
 *
 * @see {@link SignInView.Encoded} for the page's sign-in modes and recovery screens
 * @category models
 */
export const SignInView = LiteralKit([
  "Password",
  "EmailCode",
  "WorkAccount",
  "ResetPassword",
  "VerifyAddress",
  "Handoff",
  "SecondFactor"
]).pipe($I.annotate("SignInView", { description: "Which way of signing in the sign-in page shows" }))

export type SignInView = typeof SignInView.Type

export declare namespace SignInView {
  /**
   * The way of signing in shown on the page.
   *
   * @see {@link SignInView} for the schema that decodes the current sign-in view
   * @category models
   */
  export type Encoded =
    | "Password"
    | "EmailCode"
    | "WorkAccount"
    | "ResetPassword"
    | "VerifyAddress"
    | "Handoff"
    | "SecondFactor"
}
