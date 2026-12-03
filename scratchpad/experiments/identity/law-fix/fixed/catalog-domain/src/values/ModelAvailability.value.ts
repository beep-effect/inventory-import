/**
 * Whether a model can be asked: the answerer says so, and a feature with none goes straight to its rules.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Whether a model can be asked, and if not, why: no key is set, or AI is turned off (turning it off wins over a missing
 * key). With none, a feature goes straight to its rules and takes no call, and says which of the two it was.
 */
export const ModelAvailability = LiteralKit(["on", "noKey", "off"]).pipe($I.annotate("ModelAvailability", {
  description: "Whether a model can be asked now: on, noKey (no key is set) or off (AI is turned off)"
}))
/** The decoded value of `ModelAvailability`. */
export type ModelAvailability = typeof ModelAvailability.Type
/** `ModelAvailability` on the wire. */
export declare namespace ModelAvailability {
  export type Encoded = "on" | "noKey" | "off"
}
