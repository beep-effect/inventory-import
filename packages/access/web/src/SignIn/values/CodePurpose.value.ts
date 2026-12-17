/**
 * What an emailed code is for: signing in, resetting a password, checking an address, or either half of changing one.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What an emailed code is for
 *
 * **Details**
 *
 * Changing an address takes two codes: one to the current address, then one to the new address, which the first code
 * sends. Each purpose has its own step, so going between views keeps each where it was.
 *
 * @category models
 */
export const CodePurpose = LiteralKit([
  "SignIn",
  "ResetPassword",
  "VerifyAddress",
  "CurrentAddress",
  "NewAddress"
]).pipe($I.annotate("CodePurpose", { description: "What an emailed code is for" }))

export type CodePurpose = typeof CodePurpose.Type

export declare namespace CodePurpose {
  /**
   * What an emailed code is for, as written.
   *
   * @category models
   */
  export type Encoded = "SignIn" | "ResetPassword" | "VerifyAddress" | "CurrentAddress" | "NewAddress"
}
