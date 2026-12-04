/**
 * The phase of a confirm from the press through the server answer.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/** The phase of a confirm from the press through the server answer. */
export const ConfirmPhase = LiteralKit(["Idle", "Waiting", "Out"]).pipe(
  $I.annotate("ConfirmPhase", {
    description: "No confirm, waiting for a save, or a confirm sent to the server"
  })
)
export type ConfirmPhase = typeof ConfirmPhase.Type
export declare namespace ConfirmPhase {
  export type Encoded = "Idle" | "Waiting" | "Out"
}
