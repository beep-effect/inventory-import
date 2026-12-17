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
 * Their password, or one of their passkeys. An emailed code joins them once codes are sent on every stage.
 *
 * @see {@link FreshWay.Encoded} for the password and passkey choices for confirming an account
 * @category models
 */
export const FreshWay = LiteralKit(["Password", "Passkey"]).pipe(
  $I.annotate("FreshWay", { description: "How a signed-in person proves it is still them" })
)

export type FreshWay = typeof FreshWay.Type

export declare namespace FreshWay {
  /**
   * The way, as written.
   *
   * @see {@link FreshWay} for the schema that checks the password and passkey choices for confirming an account
   * @category models
   */
  export type Encoded = "Password" | "Passkey"
}
