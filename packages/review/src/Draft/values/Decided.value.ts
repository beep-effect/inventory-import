/**
 * Records whether a row became ready through a rule or through the person's answer.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What made a ready row ready: the rules, or the person's own answer
 *
 * **Details**
 *
 * Why a ready row is ready, when something happened to it: the rules fixed it, or the person decided.
 *
 * @see {@link Decided.Encoded} for the input alternatives including `"Auto"` and `"Accepted"`
 * @category models
 */
export const Decided = LiteralKit(["Auto", "Accepted", "Kept", "Edited"]).pipe(
  $I.annotate("Decided", { description: "What made a ready row ready: the rules, or the person's own answer" })
)

export type Decided = typeof Decided.Type
export declare namespace Decided {
  /**
   * The encoded value of `Decided`, written out.
   *
   * @see {@link Decided} for the schema that distinguishes the cases including `"Auto"` and `"Accepted"`
   * @category models
   */
  export type Encoded = "Auto" | "Accepted" | "Kept" | "Edited"
}
