/**
 * What was asked of Better Auth when it refused: the step a refusal is said for, since a refusal with no code worth
 * reading is said by what did not happen ("You were not signed out. Try again.").
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $AccessWebId } from "../../internal/identity.ts"

const $I = $AccessWebId.create("Access")

/**
 * What was asked of Better Auth: signing in (or in as a test account, from the menu) or out, making an account or an
 * organization, or switching to one.
 */
export const AuthStep = LiteralKit([
  "sign-in",
  "sign-in-as",
  "sign-up",
  "sign-out",
  "create-organization",
  "switch"
]).pipe($I.annoteSchema("AuthStep", { description: "What was asked of Better Auth when it refused" }))

/** One step asked of Better Auth. */
export type AuthStep = typeof AuthStep.Type

/** `AuthStep` as written. */
export declare namespace AuthStep {
  export type Encoded = "sign-in" | "sign-in-as" | "sign-up" | "sign-out" | "create-organization" | "switch"
}
