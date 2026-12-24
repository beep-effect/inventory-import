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
 * Decisions taken back by a match, stored as JSON text.
 *
 * **Details**
 *
 * What the matches of the open import took back from the stored decisions, oldest first, read from its JSON text.
 *
 * @see {@link TakenBackJson.Encoded} for the taken back json supplied as a string
 * @see {@link MatchTakeBack} for the shape of each entry in the decoded list
 * @category models
 */
export const TakenBackJson = MatchTakeBack.pipe(
  S.Array,
  S.fromJsonString,
  $I.annotate("TakenBackJson", { description: "Decisions taken back by a match, stored as JSON text." })
)
export type TakenBackJson = typeof TakenBackJson.Type
export declare namespace TakenBackJson {
  /**
   * The `TakenBackJson` shape as it is encoded.
   *
   * @see {@link TakenBackJson} for the schema that checks the taken back json supplied as a string
   * @category models
   */
  export type Encoded = string
}
