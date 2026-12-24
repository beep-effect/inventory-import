/**
 * How an editor is left: staying on its cell, to the next or the previous, or away.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * How the person left a cell's editor.
 *
 * **Details**
 *
 * How the person left the editor: Enter (`Stay`), Tab (`Next`), Shift+Tab (`Previous`), or by focus leaving the
 * editor (`Away`).
 *
 * @see {@link Leave.Encoded} for the input alternatives including `"Stay"` and `"Next"`
 * @category models
 */
export const Leave = LiteralKit(["Stay", "Next", "Previous", "Away"]).pipe(
  $I.annotate("Leave", { description: "How the person left a cell's editor." })
)

export type Leave = typeof Leave.Type

export declare namespace Leave {
  /**
   * Encoded form of {@link Leave}.
   *
   * @see {@link Leave} for the schema that distinguishes the cases including `"Stay"` and `"Next"`
   * @category models
   */
  export type Encoded = "Stay" | "Next" | "Previous" | "Away"
}
