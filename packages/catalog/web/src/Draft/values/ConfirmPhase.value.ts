/**
 * The phase of a confirm from the press through the server answer.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** The phase of a confirm from the press through the server answer. */
export const ConfirmPhase = LiteralKit(["idle", "waiting", "out"]).annotate({
  identifier: "ConfirmPhase",
  description: "No confirm, waiting for a save, or a confirm sent to the server"
})
export type ConfirmPhase = typeof ConfirmPhase.Type
export declare namespace ConfirmPhase {
  export type Encoded = "idle" | "waiting" | "out"
}
