/**
 * Why the source did not save an edit, the conflict aside.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Why the source refused a save, when it carries no row: a conflict is its own case and never one of these.
 *
 * @category models
 */
export const Refusal = LiteralKit(["Invalid", "NotAllowed", "Unavailable", "Gone"]).pipe(
  $I.annotate("Refusal", { description: "Why the source did not save an edit, the conflict aside." })
)

/**
 * Runtime type of {@link Refusal}.
 *
 * @category models
 */
export type Refusal = typeof Refusal.Type

/**
 * Companion namespace for {@link Refusal}.
 *
 * @category type-level
 */
export declare namespace Refusal {
  /**
   * Encoded form of {@link Refusal}.
   *
   * @category type-level
   */
  export type Encoded = "Invalid" | "NotAllowed" | "Unavailable" | "Gone"
}
