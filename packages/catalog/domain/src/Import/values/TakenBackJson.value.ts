/**
 * What a draft's matches took back, as its `takenBackJson` column stores it. The one thing not to break: the text is
 * the JSON of the take-backs, oldest first, and `[]` once the import is confirmed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"

import { $I } from "../../internal/identity.ts"

/**
 * What the matches of the open import took back from the stored decisions, oldest first, read from its JSON text.
 *
 * @category models
 * @since 0.0.0
 */
export const TakenBackJson = MatchTakeBack.pipe(
  S.Array,
  S.fromJsonString,
  $I.annotate("TakenBackJson", { description: "Decisions taken back by a match, stored as JSON text." })
)
export type TakenBackJson = typeof TakenBackJson.Type
export declare namespace TakenBackJson {
  export type Encoded = string
}
