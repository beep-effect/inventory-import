/**
 * How an editor is left: staying on its cell, to the next or the previous, or away.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * How the person left the editor: Enter (`Stay`), Tab (`Next`), Shift+Tab (`Previous`), or by focus leaving the
 * editor (`Away`).
 *
 * @category models
 */
export const Leave = LiteralKit(["Stay", "Next", "Previous", "Away"]).pipe(
  $I.annotate("Leave", { description: "How the person left a cell's editor." })
)

/**
 * Runtime type of {@link Leave}.
 *
 * @category models
 */
export type Leave = typeof Leave.Type

/**
 * Companion namespace for {@link Leave}.
 *
 * @category type-level
 */
export declare namespace Leave {
  /**
   * Encoded form of {@link Leave}.
   *
   * @category type-level
   */
  export type Encoded = "Stay" | "Next" | "Previous" | "Away"
}
