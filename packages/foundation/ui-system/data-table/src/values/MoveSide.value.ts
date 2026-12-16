/**
 * Where a column goes in a gesture: towards the start of the row (`Left`, the menu's "Move left") or its end.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Which way a column moves.
 *
 * **Details**
 *
 * Where a column goes in a gesture: towards the start of the row (`Left`, the menu's "Move left") or its end.
 *
 * @category models
 */
export const MoveSide = LiteralKit(["Left", "Right"]).pipe(
  $I.annotate("MoveSide", { description: "Which way a column moves." })
)

export type MoveSide = typeof MoveSide.Type

export declare namespace MoveSide {
  /**
   * Encoded form of {@link MoveSide}.
   *
   * @category models
   */
  export type Encoded = "Left" | "Right"
}
