/**
 * The two states a proposer can claim.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * The two states a proposer can claim.
 *
 * @see {@link BlockerState.Encoded} for the two claimable states.
 * @category models
 */
export const BlockerState = LiteralKit(["Blocked", "Cleared"]).pipe(
  $I.annotate("BlockerState", { description: "The two states a proposer can claim." })
)
export type BlockerState = typeof BlockerState.Type
export declare namespace BlockerState {
  /**
   * The encoded form of BlockerState.
   *
   * @see {@link BlockerState} for restricting claims to Blocked or Cleared.
   * @category models
   */
  export type Encoded = "Blocked" | "Cleared"
}
