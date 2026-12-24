/**
 * Whether the review's lossless rule fixes are proposed to the person or applied for them.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Whether the lossless rule fixes are proposed to the person or applied for them
 *
 * **Details**
 *
 * `Propose`: each lossless rule fix waits for the person. `Apply`: each is in force until the person undoes it.
 *
 * @see {@link RuleFixMode.Encoded} for the input alternatives `"Propose"` and `"Apply"`
 * @category models
 */
export const RuleFixMode = LiteralKit(["Propose", "Apply"]).pipe(
  $I.annotate("RuleFixMode", {
    description: "Whether the lossless rule fixes are proposed to the person or applied for them"
  })
)
export type RuleFixMode = typeof RuleFixMode.Type
export declare namespace RuleFixMode {
  /**
   * The `RuleFixMode` shape as it is encoded.
   *
   * @see {@link RuleFixMode} for the schema that distinguishes the cases `"Propose"` and `"Apply"`
   * @category models
   */
  export type Encoded = "Propose" | "Apply"
}
