/**
 * The two states a proposer can claim.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * The two states a proposer can claim.
 *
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
   * @category models
   */
  export type Encoded = "Blocked" | "Cleared"
}
