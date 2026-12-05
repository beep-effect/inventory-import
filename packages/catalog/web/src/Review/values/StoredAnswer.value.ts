/**
 * The answers that settle a difference between a file row and a stored item.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredChoiceKind } from "@inventory/catalog-contract/Import/values/StoredChoice.value"

import { $I } from "../../internal/identity.ts"

/**
 * The choices to keep a stored item or replace it with the file's row
 *
 * **Details**
 *
 * One of the two `StoredAnswer` names.
 *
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
   * @category models
   */
  export type Encoded = "Keep" | "Replace"
}

/**
 * Whether a value the region holds under `storedChoice` is a keep-or-replace answer.
 *
 * @category predicates
 */
export const isStoredAnswer = S.is(StoredAnswer)
