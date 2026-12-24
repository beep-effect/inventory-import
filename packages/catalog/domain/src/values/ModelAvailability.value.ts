/**
 * The suggestion and view operations report availability before a feature spends a call.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Whether a model can be asked now: on, noKey (no key is set) or off (AI is turned off)
 *
 * **Details**
 *
 * Whether a model can be asked, and if not, why: no key is set, or AI is turned off (turning it off wins over a missing
 * key). With none, a feature goes straight to its rules and takes no call, and says which of the two it was.
 *
 * @see {@link ModelAvailability.Encoded} for the input alternatives including `"On"` and `"NoKey"`
 * @category models
 */
export const ModelAvailability = LiteralKit(["On", "NoKey", "Off"]).pipe(
  $I.annotate("ModelAvailability", {
    description: "Whether a model can be asked now: on, noKey (no key is set) or off (AI is turned off)"
  })
)
export type ModelAvailability = typeof ModelAvailability.Type
export declare namespace ModelAvailability {
  /**
   * The `ModelAvailability` shape as it is encoded.
   *
   * @see {@link ModelAvailability} for the schema that distinguishes the cases including `"On"` and `"NoKey"`
   * @category models
   */
  export type Encoded = "On" | "NoKey" | "Off"
}
