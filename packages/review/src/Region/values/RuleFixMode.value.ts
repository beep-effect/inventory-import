/**
 * Controls whether a rule fix arrives as a proposal or already in force.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Whether rule fixes arrive as proposals or in force
 *
 * **Details**
 *
 * Whether rule fixes arrive as proposals the person takes, or in force on arrival.
 *
 * Whether rule fixes wait for acceptance or arrive in force.
 *
 * @see {@link RuleFixMode.Encoded} for the input alternatives `"Propose"` and `"Apply"`
 * @category models
 */
export const RuleFixMode = LiteralKit(["Propose", "Apply"]).pipe(
  $I.annotate("RuleFixMode", { description: "Whether rule fixes arrive as proposals or in force" })
)

export type RuleFixMode = typeof RuleFixMode.Type
export declare namespace RuleFixMode {
  /**
   * The encoded value of `RuleFixMode`, written out.
   *
   * @see {@link RuleFixMode} for the schema that distinguishes the cases `"Propose"` and `"Apply"`
   * @category models
   */
  export type Encoded = "Propose" | "Apply"
}

/**
 * The review's two ways of presenting rule fixes.
 *
 * @category constants
 */
export const ruleFixModes = RuleFixMode.Enum
