/**
 * Whether a model can be asked: the answerer says so, and a feature with none goes straight to its rules.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** Whether a model can be asked. With none, a feature goes straight to its rules and takes no call. */
export const ModelAvailability = LiteralKit(["on", "off"]).annotate({
  identifier: "ModelAvailability",
  description: "Whether a model can be asked now"
})
/** The decoded value of `ModelAvailability`. */
export type ModelAvailability = typeof ModelAvailability.Type
/** `ModelAvailability` on the wire. */
export declare namespace ModelAvailability {
  export type Encoded = "on" | "off"
}
