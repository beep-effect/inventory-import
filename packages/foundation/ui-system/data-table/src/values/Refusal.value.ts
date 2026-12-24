/**
 * Why the source did not save an edit, the conflict aside.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Why the source did not save an edit, the conflict aside.
 *
 * **Details**
 *
 * Why the source refused a save, when it carries no row: a conflict is its own case and never one of these.
 *
 * @see {@link Refusal.Encoded} for the input alternatives including `"Invalid"` and `"NotAllowed"`
 * @category models
 */
export const Refusal = LiteralKit(["Invalid", "NotAllowed", "Unavailable", "Gone"]).pipe(
  $I.annotate("Refusal", { description: "Why the source did not save an edit, the conflict aside." })
)

export type Refusal = typeof Refusal.Type

export declare namespace Refusal {
  /**
   * Encoded form of {@link Refusal}.
   *
   * @see {@link Refusal} for the schema that distinguishes the cases including `"Invalid"` and `"NotAllowed"`
   * @category models
   */
  export type Encoded = "Invalid" | "NotAllowed" | "Unavailable" | "Gone"
}
