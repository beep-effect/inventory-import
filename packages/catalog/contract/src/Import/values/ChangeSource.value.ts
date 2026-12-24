/**
 * Where a value an import wrote came from: a rule, a model's suggestion, or the person.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Where the new value came from: a rule, a model's suggestion the person accepted, or the person
 *
 * **Details**
 *
 * Where a written value came from: a rule, a model's suggestion, or the person.
 *
 * @see {@link ChangeSource.Encoded} for the input alternatives including `"Rule"` and `"Model"`
 * @category models
 */
export const ChangeSource = LiteralKit(["Rule", "Model", "Person"]).pipe(
  $I.annotate("ChangeSource", {
    description: "Where the new value came from: a rule, a model's suggestion the person accepted, or the person"
  })
)
export type ChangeSource = typeof ChangeSource.Type
export declare namespace ChangeSource {
  /**
   * The encoded value of `ChangeSource`, written out.
   *
   * @see {@link ChangeSource} for the schema that distinguishes the cases including `"Rule"` and `"Model"`
   * @category models
   */
  export type Encoded = "Rule" | "Model" | "Person"
}
