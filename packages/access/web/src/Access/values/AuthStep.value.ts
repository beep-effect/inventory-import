/**
 * {@link AuthStep} identifies the action Better Auth refused. When the error code gives no useful detail,
 * the message names the failed action, as in "You were not signed out. Try again."
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What was asked of Better Auth when it refused
 *
 * **Details**
 *
 * What was asked of Better Auth: signing in (or in as a test account, from the menu) or out, making an account or an
 * organization, or switching to one.
 *
 * @see {@link AuthStep.Encoded} for the action names used to select refusal messages
 * @category models
 */
export const AuthStep = LiteralKit([
  "SignIn",
  "SignInAs",
  "SignUp",
  "SignOut",
  "CreateOrganization",
  "Switch",
  "VerifyEmail",
  "ResetPassword",
  "ChangeEmail"
]).pipe($I.annotate("AuthStep", { description: "What was asked of Better Auth when it refused" }))

export type AuthStep = typeof AuthStep.Type

export declare namespace AuthStep {
  /**
   * The action name used to choose a message when authentication fails.
   *
   * @see {@link AuthStep} for the schema that recognizes authentication actions
   * @category models
   */
  export type Encoded =
    | "SignIn"
    | "SignInAs"
    | "SignUp"
    | "SignOut"
    | "CreateOrganization"
    | "Switch"
    | "VerifyEmail"
    | "ResetPassword"
    | "ChangeEmail"
}
