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
 * @category models
 */
export const ProposalSource = LiteralKit(["Rule", "Model", "Person"]).pipe(
  $I.annotate("ProposalSource", {
    description: "Who prepared a proposed value."
  })
)

/** The decoded value of `ProposalSource`. */
export type ProposalSource = typeof ProposalSource.Type

export declare namespace ProposalSource {
  /** A proposal's source on the wire. */
  export type Encoded = "Rule" | "Model" | "Person"
}
