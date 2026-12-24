/**
 * The answers that settle a difference between a file row and a stored item.
 *
 * @packageDocumentation
 */

import { StoredChoiceKind } from "@inventory/catalog-contract/Import/values/StoredChoice.value"

import { $I } from "../../internal/identity.ts"

/**
 * The choices to keep a stored item or replace it with the file's row
 *
 * **Details**
 *
 * The `Keep` and `Replace` cases of {@link StoredChoiceKind} settle the choice.
 *
 * @see {@link StoredAnswer.Encoded} for the input alternatives `"Keep"` and `"Replace"`
 * @category models
 */
export const StoredAnswer = StoredChoiceKind.pick(["Keep", "Replace"]).pipe(
  $I.annotate("StoredAnswer", { description: "The choices to keep a stored item or replace it with the file's row" })
)
export type StoredAnswer = typeof StoredAnswer.Type

export declare namespace StoredAnswer {
  /**
   * The stored answer as carried by the review region.
   *
   * @see {@link StoredAnswer} for the schema that distinguishes the cases `"Keep"` and `"Replace"`
   * @category models
   */
  export type Encoded = "Keep" | "Replace"
}

/**
 * Whether a value the region holds under `storedChoice` is a keep-or-replace answer.
 *
 * @category predicates
 */
export const isStoredAnswer = StoredAnswer.is
