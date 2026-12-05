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
 * @category models
 */
export const ChangeSource = LiteralKit(["Rule", "Model", "Person"]).pipe(
  $I.annotate("ChangeSource", {
    description: "Where the new value came from: a rule, a model's suggestion the person accepted, or the person"
  })
)
/** The decoded value of `ChangeSource`. */
export type ChangeSource = typeof ChangeSource.Type
export declare namespace ChangeSource {
  /**
   * The encoded value of `ChangeSource`, written out.
   *
   * @category models
   */
  export type Encoded = "Rule" | "Model" | "Person"
}
