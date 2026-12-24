/**
 * The phase of a confirm from the press through the server answer.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * No confirm, waiting for a save, or a confirm sent to the server
 *
 * **Details**
 *
 * The phase of a confirm from the press through the server answer.
 *
 * @see {@link ConfirmPhase.Encoded} for the input alternatives including `"Idle"` and `"Waiting"`
 * @category models
 */
export const ConfirmPhase = LiteralKit(["Idle", "Waiting", "Out"]).pipe(
  $I.annotate("ConfirmPhase", {
    description: "No confirm, waiting for a save, or a confirm sent to the server"
  })
)
export type ConfirmPhase = typeof ConfirmPhase.Type
export declare namespace ConfirmPhase {
  /**
   * `ConfirmPhase` encodes as `"Idle"`, `"Waiting"`, or `"Out"`.
   *
   * @see {@link ConfirmPhase} for the schema that distinguishes the cases including `"Idle"` and `"Waiting"`
   * @category models
   */
  export type Encoded = "Idle" | "Waiting" | "Out"
}
