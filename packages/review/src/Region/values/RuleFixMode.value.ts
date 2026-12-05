/**
 * `RuleFixMode`, as `internal/schema/vocabulary.ts` first wrote it.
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
 * @category models
 */
export const RuleFixMode = LiteralKit(["Propose", "Apply"]).pipe(
  $I.annotate("RuleFixMode", { description: "Whether rule fixes arrive as proposals or in force" })
)

/** Whether rule fixes wait for acceptance or arrive in force. */
export type RuleFixMode = typeof RuleFixMode.Type
export declare namespace RuleFixMode {
  /**
   * The encoded value of `RuleFixMode`, written out.
   *
   * @category models
   */
  export type Encoded = "Propose" | "Apply"
}

/** The review's two ways of presenting rule fixes. */
export const ruleFixModes = RuleFixMode.Enum
