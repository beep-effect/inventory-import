/**
 * Progress of a proposal through review.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Progress of a proposal through review.
 *
 * @see {@link ProposalStatus.Encoded} for the review status strings.
 * @category models
 */
export const ProposalStatus = LiteralKit(["Pending", "Accepted", "Rejected"]).pipe(
  $I.annotate("ProposalStatus", { description: "Progress of a proposal through review." })
)
export type ProposalStatus = typeof ProposalStatus.Type
export declare namespace ProposalStatus {
  /**
   * The encoded form of ProposalStatus.
   *
   * @see {@link ProposalStatus} for checking the status against the three allowed statuses.
   * @category models
   */
  export type Encoded = "Pending" | "Accepted" | "Rejected"
}
