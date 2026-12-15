/**
 * Stable identifier retained across proposal retries.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Stable identifier retained across proposal retries.
 *
 * @category models
 */
export const ProposalId = S.NonEmptyString.pipe(S.brand("ProposalId")).pipe(
  $I.annotate("ProposalId", { description: "Stable identifier retained across proposal retries." })
)
export type ProposalId = typeof ProposalId.Type
export declare namespace ProposalId {
  /**
   * The encoded form of ProposalId.
   *
   * @category models
   */
  export type Encoded = string
}
