/**
 * `RuleFixMode`, as `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** Whether rule fixes arrive as proposals the person takes, or in force on arrival. */
export const RuleFixMode = LiteralKit(["Propose", "Apply"]).pipe(
  $I.annoteSchema("RuleFixMode", { description: "Whether rule fixes arrive as proposals or in force" })
)

/** Whether rule fixes wait for acceptance or arrive in force. */
export type RuleFixMode = typeof RuleFixMode.Type
/** The encoded value of `RuleFixMode`, written out. */
export declare namespace RuleFixMode {
  export type Encoded = "Propose" | "Apply"
}

/** The review's two ways of presenting rule fixes. */
export const ruleFixModes = RuleFixMode.Enum
