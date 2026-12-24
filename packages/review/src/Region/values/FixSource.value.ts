/**
 * Identifies whether a rule or a model prepared a fix.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Who prepared a fix: a fixed rule or a model.
 *
 * @see {@link FixSource.Encoded} for the input alternatives `"Rule"` and `"Model"`
 * @category models
 */
export const FixSource = LiteralKit(["Rule", "Model"]).pipe(
  $I.annotate("FixSource", { description: "Who prepared a fix: a fixed rule or a model." })
)

export type FixSource = typeof FixSource.Type
export declare namespace FixSource {
  /**
   * The encoded value of `FixSource`, written out.
   *
   * @see {@link FixSource} for the schema that distinguishes the cases `"Rule"` and `"Model"`
   * @category models
   */
  export type Encoded = "Rule" | "Model"
}
