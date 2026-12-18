/**
 * A question about one proposal waiting for a ruling.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { ProposalId } from "./ProposalId.id.ts"

/**
 * A question about one proposal waiting for a ruling.
 *
 * @see {@link GetPendingProposalInput.Encoded} for the proposal id on the wire.
 * @category models
 */
export class GetPendingProposalInput extends S.Opaque<GetPendingProposalInput, { readonly brand: unique symbol }>()(
  S.Struct({
    proposalId: ProposalId.annotateKey({ description: "Proposal to review." })
  }).pipe(
    $I.annotate("GetPendingProposalInput", { description: "A question about one proposal waiting for a ruling." })
  )
) {}
export declare namespace GetPendingProposalInput {
  /**
   * The encoded form of GetPendingProposalInput.
   *
   * @see {@link GetPendingProposalInput} for the proposal it names.
   * @category models
   */
  export interface Encoded {
    readonly proposalId: ProposalId.Encoded
  }
}
