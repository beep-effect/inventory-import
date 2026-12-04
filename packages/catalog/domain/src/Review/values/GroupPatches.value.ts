/**
 * A group's `patch` text: its distinct patches, as the JSON the group holds. The one thing not to break: the patches
 * are in the order of the group's `rows` lists, one list for each patch.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { patchVocabulary } from "../../internal/pascalReviewText.ts"
import { Patch } from "./Patch.value.ts"

/**
 * A group's `patch` text: its distinct patches, as JSON.
 *
 * @category models
 */
export const GroupPatches = S.String.pipe(
  S.decodeTo(S.String, patchVocabulary),
  S.decodeTo(Patch.pipe(S.Array, S.fromJsonString)),
  $I.annotate("GroupPatches", {
    description: "A group's distinct patches, as the text the group holds"
  })
)
export type GroupPatches = typeof GroupPatches.Type
export declare namespace GroupPatches {
  export type Encoded = string
}
