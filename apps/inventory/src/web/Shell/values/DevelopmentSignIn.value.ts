/**
 * Development sign-in progress.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"

/**
 * The development sign-in: not wanted or ended, failed, or on its way
 *
 * @see {@link DevelopmentSignIn.Encoded} for the input alternatives including `"Idle"` and `"Failed"`
 * @category models
 */
export const DevelopmentSignIn = LiteralKit(["Idle", "Failed", "SigningIn"]).pipe(
  $I.annotate("DevelopmentSignIn", {
    description: "The development sign-in: not wanted or ended, failed, or on its way"
  })
)

export type DevelopmentSignIn = typeof DevelopmentSignIn.Type

export declare namespace DevelopmentSignIn {
  /**
   * The phase of the development sign-in.
   *
   * @see {@link DevelopmentSignIn} for the schema that distinguishes the cases including `"Idle"` and `"Failed"`
   * @category models
   */
  export type Encoded = "Idle" | "Failed" | "SigningIn"
}
