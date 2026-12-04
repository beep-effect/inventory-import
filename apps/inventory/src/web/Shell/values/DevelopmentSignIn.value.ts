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
   * @category models
   */
  export type Encoded = "Idle" | "Failed" | "SigningIn"
}
