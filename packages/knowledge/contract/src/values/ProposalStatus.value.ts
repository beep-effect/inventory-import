/**
 * Progress of a proposal through review.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Progress of a proposal through review.
 *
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
   * @category models
   */
  export type Encoded = "Pending" | "Accepted" | "Rejected"
}
