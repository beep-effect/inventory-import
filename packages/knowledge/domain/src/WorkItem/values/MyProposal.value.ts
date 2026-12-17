/**
 * One of the caller's own claims with its review outcome, without its private note.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import type { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import type { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import type { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import type { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import type { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { ProposalStatus } from "@inventory/knowledge-contract/values/ProposalStatus.value"
import type { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import type { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import type { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { $I } from "../../internal/identity.ts"
import { Proposal } from "./Proposal.value.ts"

/**
 * One of the caller's own claims with its review outcome, without its private note.
 *
 * **Details**
 *
 * It is a {@link Proposal} without `note` and `proposer`: the caller is the proposer, and a note is the reviewer's
 * alone. `returnReason` is there only for a returned claim.
 *
 * @see {@link MyProposal.Encoded} for the claim and its outcome on the wire.
 * @category models
 */
export class MyProposal extends S.Opaque<MyProposal, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Struct.omit(Proposal.fields, ["note", "proposer"]),
    status: ProposalStatus.annotateKey({ description: "Review status." }),
    returnReason: ReturnReason.annotateKey({ description: "Reason for a return." }).pipe(S.OptionFromOptionalKey),
    itemWithdrawn: S.Boolean.annotateKey({ description: "Whether the step was withdrawn." })
  }).pipe(
    $I.annotate("MyProposal", {
      description: "One of the caller's own claims with its review outcome, without its private note."
    })
  )
) {}
export declare namespace MyProposal {
  /**
   * The encoded form of MyProposal.
   *
   * @see {@link MyProposal} for the claim it reads.
   * @category models
   */
  export interface Encoded {
    readonly item: WorkItemRef.Encoded
    readonly proposalId: ProposalId.Encoded
    readonly state: BlockerState.Encoded
    readonly reason: Reason.Encoded
    readonly validFrom: string
    readonly correction?: Correction.Encoded
    readonly support: readonly [EvidenceRef.Encoded, ...ReadonlyArray<EvidenceRef.Encoded>]
    readonly probes: ReadonlyArray<ProbeResult.Encoded>
    readonly head: Revision.Encoded
    readonly digest: Digest.Encoded
    readonly submittedAt: string
    readonly status: ProposalStatus.Encoded
    readonly returnReason?: ReturnReason.Encoded
    readonly itemWithdrawn: boolean
  }
}
