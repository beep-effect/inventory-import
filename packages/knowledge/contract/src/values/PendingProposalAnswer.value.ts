/**
 * A proposal waiting for a ruling, as a reviewer signs it, or word that none with that id is waiting.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ProposePayload } from "../Propose.payload.ts"
import { $I } from "../internal/identity.ts"
import type { BlockerState } from "./BlockerState.value.ts"
import type { Correction } from "./Correction.value.ts"
import { Digest } from "./Digest.value.ts"
import { EvidenceRef } from "./EvidenceRef.value.ts"
import { ProbeResult } from "./ProbeResult.value.ts"
import { ProposalId } from "./ProposalId.id.ts"
import type { Reason } from "./Reason.value.ts"
import { Revision } from "./Revision.value.ts"
import { RulingToSign } from "./RulingToSign.value.ts"
import { WorkItemRef } from "./WorkItemRef.value.ts"

/**
 * A proposal waiting for a ruling, as a reviewer signs it, or word that none with that id is waiting.
 *
 * **Details**
 *
 * `Pending` carries the claim, each cited source with its digest and authorship label, the probe results recorded
 * with it, the publication head it is ruled at, whether an `Independent` source backs it, and the two rulings to sign.
 * `NotPending` answers alike for a proposal already ruled on, one of another organization and an id nobody used, so
 * the answer tells another organization nothing.
 *
 * @see {@link PendingProposalAnswer.Encoded} for the fields each answer tag requires.
 * @category models
 */
export const PendingProposalAnswer = S.TaggedUnion({
  Pending: {
    item: WorkItemRef.annotateKey({ description: "Step the claim is about." }),
    proposalId: ProposalId.annotateKey({ description: "Proposal to rule on." }),
    // The claim as it was proposed: the same keys as the Propose route's body.
    state: ProposePayload.fields.state,
    reason: ProposePayload.fields.reason,
    validFrom: ProposePayload.fields.validFrom,
    correction: ProposePayload.fields.correction,
    support: S.NonEmptyArray(EvidenceRef.annotateKey({ description: "One cited source." })).annotateKey({
      description: "Sources cited for the claim, each with its digest and authorship."
    }),
    probes: S.Array(ProbeResult.annotateKey({ description: "One recorded check." })).annotateKey({
      description: "Probe results recorded with the claim."
    }),
    digest: Digest.annotateKey({ description: "The proposal's digest as reviewed." }),
    head: Revision.annotateKey({ description: "Publication head the ruling is made at." }),
    openedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the review began." }),
    independent: S.Boolean.annotateKey({ description: "An independently authored source backs the claim." }),
    accept: RulingToSign.annotateKey({ description: "The accept to sign." }),
    reject: RulingToSign.annotateKey({ description: "The return to sign." })
  },
  NotPending: {}
}).pipe(
  $I.annotate("PendingProposalAnswer", {
    description: "A proposal waiting for a ruling, as a reviewer signs it, or word that none with that id is waiting."
  })
)
export type PendingProposalAnswer = typeof PendingProposalAnswer.Type
export declare namespace PendingProposalAnswer {
  /**
   * The Pending case of PendingProposalAnswer.
   *
   * @category models
   */
  export type Pending = Extract<PendingProposalAnswer, { readonly _tag: "Pending" }>
  /**
   * Encoded fields for Pending.
   *
   * @category models
   */
  export namespace Pending {
    /**
     * The Pending case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Pending"

      readonly item: WorkItemRef.Encoded
      readonly proposalId: ProposalId.Encoded
      readonly state: BlockerState.Encoded
      readonly reason: Reason.Encoded
      readonly validFrom: string
      readonly correction?: Correction.Encoded
      readonly support: readonly [EvidenceRef.Encoded, ...ReadonlyArray<EvidenceRef.Encoded>]
      readonly probes: ReadonlyArray<ProbeResult.Encoded>
      readonly digest: Digest.Encoded
      readonly head: Revision.Encoded
      readonly openedAt: string
      readonly independent: boolean
      readonly accept: RulingToSign.Encoded
      readonly reject: RulingToSign.Encoded
    }
  }
  /**
   * The NotPending case of PendingProposalAnswer.
   *
   * @category models
   */
  export type NotPending = Extract<PendingProposalAnswer, { readonly _tag: "NotPending" }>
  /**
   * Encoded fields for NotPending.
   *
   * @category models
   */
  export namespace NotPending {
    /**
     * The NotPending case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotPending"
    }
  }
  /**
   * The encoded form of PendingProposalAnswer.
   *
   * @see {@link PendingProposalAnswer} for when each answer is given.
   * @category models
   */
  export type Encoded = Pending.Encoded | NotPending.Encoded
}
