/**
 * Whether the review's lossless rule fixes are proposed to the person or applied for them.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/** propose: each lossless rule fix waits for the person. apply: each is in force until the person undoes it. */
export const RuleFixMode = LiteralKit(["propose", "apply"]).pipe($I.annotate("RuleFixMode", {
  description: "Whether the lossless rule fixes are proposed to the person or applied for them"
}))
/** The decoded value of `RuleFixMode`. */
export type RuleFixMode = typeof RuleFixMode.Type
/** `RuleFixMode` on the wire. */
export declare namespace RuleFixMode {
  export type Encoded = "propose" | "apply"
}
