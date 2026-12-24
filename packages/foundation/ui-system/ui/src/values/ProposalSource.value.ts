/**
 * Who prepared a proposed value: a fixed rule, a model, or the person.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Who prepared a proposed value.
 *
 * **Details**
 *
 * Who prepared a change: a fixed rule, a model, or the person. `undefined` when the caller did not say.
 *
 * @see {@link ProposalSource.Encoded} for the input alternatives including `"Rule"` and `"Model"`
 * @category models
 */
export const ProposalSource = LiteralKit(["Rule", "Model", "Person"]).pipe(
  $I.annotate("ProposalSource", {
    description: "Who prepared a proposed value."
  })
)

export type ProposalSource = typeof ProposalSource.Type

export declare namespace ProposalSource {
  /**
   * A proposal's source on the wire.
   *
   * @see {@link ProposalSource} for the schema that distinguishes the cases including `"Rule"` and `"Model"`
   * @category models
   */
  export type Encoded = "Rule" | "Model" | "Person"
}
