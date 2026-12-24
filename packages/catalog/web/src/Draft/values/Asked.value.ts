/**
 * What a group of lines above the review asks.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The question a group of decision lines asks
 *
 * **Details**
 *
 * What a line asks: whose decision stands where somebody decided the row since, or where what is saved is none of the
 * person's decisions alive and this tab cannot tell who saved it; which tab's; or only to let a refused one go.
 *
 * @see {@link Asked.Encoded} for the input alternatives including `"Since"` and `"Saved"`
 * @category models
 */
export const Asked = LiteralKit(["Since", "Saved", "Tabs", "Refused"]).pipe(
  $I.annotate("Asked", {
    description: "The question a group of decision lines asks"
  })
)
export type Asked = typeof Asked.Type
export declare namespace Asked {
  /**
   * `Asked` encodes as `"Since"`, `"Saved"`, `"Tabs"`, or `"Refused"`.
   *
   * @see {@link Asked} for the schema that distinguishes the cases including `"Since"` and `"Saved"`
   * @category models
   */
  export type Encoded = "Since" | "Saved" | "Tabs" | "Refused"
}
