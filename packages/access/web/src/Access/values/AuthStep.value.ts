/**
 * {@link AuthStep} identifies the action Better Auth refused. Status 429 selects the rate-limit message even for an unknown code.
 * If no more specific message applies, a missing status prompts a connection check. The failed action supplies
 * the final fallback, as in "You were not signed out. Try again."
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
