/**
 * Progress and refusal messages for the emailed link.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The state of a single use of an emailed link in the current page.
 *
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
   * @category models
   */
  export type Encoded = "Idle" | "Opening" | "Opened" | "AccountOpen" | "InvalidLink" | "SlowDown" | "Unavailable"
}
