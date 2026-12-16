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
 * @see {@link ProposalId.Encoded} for the proposal identifier string.
 * @category models
 */
export const ProposalId = S.NonEmptyString.pipe(
  S.brand("ProposalId"),
  $I.annotate("ProposalId", { description: "Stable identifier retained across proposal retries." })
)
export type ProposalId = typeof ProposalId.Type
export declare namespace ProposalId {
  /**
   * The encoded form of ProposalId.
   *
   * @see {@link ProposalId} for rejecting an empty proposal identifier.
   * @category models
   */
  export type Encoded = string
}
