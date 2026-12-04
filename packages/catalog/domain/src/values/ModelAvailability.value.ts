/**
 * Whether a model can be asked: the answerer says so, and a feature with none goes straight to its rules.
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
   * @category models
   */
  export type Encoded = "On" | "NoKey" | "Off"
}
