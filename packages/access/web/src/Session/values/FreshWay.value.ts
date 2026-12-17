/**
 * How a signed-in person proves it is still them when the server asks for a fresh sign-in.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * How a signed-in person proves it is still them
 *
 * **Details**
 *
 * A password, a registered passkey or an emailed code where the site offers it.
 *
 * @see {@link FreshWay.Encoded} for the available choices for confirming an account
 * @category models
 */
export const FreshWay = LiteralKit(["Password", "Passkey", "EmailCode"]).pipe(
  $I.annotate("FreshWay", { description: "How a signed-in person proves it is still them" })
)

export type FreshWay = typeof FreshWay.Type

export declare namespace FreshWay {
  /**
   * The way, as written.
   *
   * @see {@link FreshWay} for the schema that checks the available choices for confirming an account
   * @category models
   */
  export type Encoded = "Password" | "Passkey" | "EmailCode"
}
