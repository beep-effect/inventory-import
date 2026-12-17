/**
 * A review or publication settled a pending claim.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"

import { $I } from "../../internal/identity.ts"
import { Ruler } from "./Ruler.value.ts"

/**
 * A signed return or the acceptance that closed a duplicate.
 *
 * @see {@link RejectionOrigin.Encoded} for the recorded decision.
 * @category models
 */
export const RejectionOrigin = S.TaggedUnion({
  Reviewed: {
    ruler: Ruler.annotateKey({ description: "Administrator and rejection signature." }),
    openedAt: S.DateTimeUtcFromString.annotateKey({ description: "Start of review." }),
    returnReason: ReturnReason.annotateKey({ description: "Why the reviewer returned the claim." })
  },
  AlreadyPublished: {
    acceptedProposalId: ProposalId.annotateKey({ description: "Proposal accepted in the same commit." }),
    additionalProposalIds: S.NonEmptyArray(ProposalId.annotateKey({ description: "Another matching proposal." }))
      .annotateKey({ description: "Remaining duplicates closed by this acceptance." })
      .pipe(S.OptionFromOptionalKey)
  }
}).pipe($I.annotate("RejectionOrigin", { description: "A signed return or the acceptance that closed a duplicate." }))

export type RejectionOrigin = typeof RejectionOrigin.Type
export declare namespace RejectionOrigin {
  /**
   * A reviewer signed this return.
   *
   * @category models
   */
  export type Reviewed = Extract<RejectionOrigin, { readonly _tag: "Reviewed" }>
  /**
   * Encoded reviewer details.
   *
   * @category models
   */
  export namespace Reviewed {
    /**
     * A signed return on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Reviewed"
      readonly ruler: Ruler.Encoded
      readonly openedAt: string
      readonly returnReason: ReturnReason.Encoded
    }
  }
  /**
   * Acceptance of the same claim settled this duplicate.
   *
   * @category models
   */
  export type AlreadyPublished = Extract<RejectionOrigin, { readonly _tag: "AlreadyPublished" }>
  /**
   * Encoded duplicate closure.
   *
   * @category models
   */
  export namespace AlreadyPublished {
    /**
     * The accepted proposal in the same commit.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AlreadyPublished"
      readonly acceptedProposalId: ProposalId.Encoded
      readonly additionalProposalIds?: readonly [ProposalId.Encoded, ...ReadonlyArray<ProposalId.Encoded>]
    }
  }
  /**
   * The decision stored with a rejected proposal.
   *
   * @see {@link RejectionOrigin} for the distinction between a review and a duplicate closure.
   * @category models
   */
  export type Encoded = Reviewed.Encoded | AlreadyPublished.Encoded
}
