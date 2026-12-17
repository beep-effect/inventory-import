/**
 * Progress and refusal messages for the emailed link.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What the browser knows about opening an emailed link
 *
 * @see {@link DemoSignIn.Encoded} for the possible progress and refusal states of the sign-in screen.
 * @category models
 */
export const DemoSignIn = LiteralKit([
  "Idle",
  "Opening",
  "Opened",
  "AccountOpen",
  "InvalidLink",
  "SlowDown",
  "Unavailable"
]).pipe($I.annotate("DemoSignIn", { description: "What the browser knows about opening an emailed link" }))

export type DemoSignIn = typeof DemoSignIn.Type

export declare namespace DemoSignIn {
  /**
   * The progress state as plain text.
   *
   * @see {@link DemoSignIn} for the schema that accepts only the named sign-in states.
   * @category models
   */
  export type Encoded = "Idle" | "Opening" | "Opened" | "AccountOpen" | "InvalidLink" | "SlowDown" | "Unavailable"
}
