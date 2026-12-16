/**
 * The level a column's problem is found at.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Which level of the match gave a part of a column.
 *
 * **Details**
 *
 * The three levels of the match, most specific first.
 *
 * @category models
 */
export const Level = LiteralKit(["Property", "ValueType", "DataType"]).pipe(
  $I.annotate("Level", { description: "Which level of the match gave a part of a column." })
)

export type Level = typeof Level.Type

export declare namespace Level {
  /**
   * Encoded form of {@link Level}.
   *
   * @category models
   */
  export type Encoded = "Property" | "ValueType" | "DataType"
}
