/**
 * A supported claim awaiting a separate ruling.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { Note } from "@inventory/knowledge-contract/values/Note.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { $I } from "../../internal/identity.ts"
import { Proposer } from "./Proposer.value.ts"

/**
 * A supported claim awaiting a separate ruling.
 *
 * @see {@link Proposal.Encoded} for the claim, supporting evidence and review metadata.
 * @category models
 */
export class Proposal extends S.Opaque<Proposal, { readonly brand: unique symbol }>()(
  S.Struct({
    item: WorkItemRef.annotateKey({ description: "Step being reviewed." }),
    proposalId: ProposalId.annotateKey({ description: "Identifier chosen by the sender." }),
    state: BlockerState.annotateKey({ description: "Claim about the step." }),
    reason: Reason.annotateKey({ description: "Dependency and target." }),
    validFrom: S.DateTimeUtcFromString.annotateKey({ description: "Inclusive start of the claim." }),
    correction: Correction.annotateKey({ description: "Change or refutation of an earlier publication." }).pipe(
      S.OptionFromOptionalKey
    ),
    support: S.NonEmptyArray(EvidenceRef.annotateKey({ description: "One EvidenceRef." })).annotateKey({
      description: "Sources supporting the claim."
    }),
    probes: S.Array(ProbeResult.annotateKey({ description: "One ProbeResult." })).annotateKey({
      description: "Observations supporting the claim."
    }),
    proposer: Proposer.annotateKey({ description: "Who raised the claim." }),
    head: Revision.annotateKey({ description: "Publication head reviewed by the sender." }),
    note: Note.annotateKey({ description: "Private review text." }).pipe(S.OptionFromOptionalKey),
    digest: Digest.annotateKey({ description: "Hash of the proposed claim." }),
    submittedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the proposal was recorded." })
  }).pipe($I.annotate("Proposal", { description: "A supported claim awaiting a separate ruling." }))
) {
  /** Reject extra wire fields, including an end date on an open-ended claim.
   * @category decoding
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this, { onExcessProperty: "error" })
}
export declare namespace Proposal {
  /**
   * The encoded form of Proposal.
   *
   * @see {@link Proposal} for requiring evidence and decoding the submission time.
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
    readonly proposer: Proposer.Encoded
    readonly head: Revision.Encoded
    readonly note?: Note.Encoded
    readonly digest: Digest.Encoded
    readonly submittedAt: string
  }
}
