/**
 * A group's `patch` text: its distinct patches, as the JSON the group holds. The one thing not to break: the patches
 * are in the order of the group's `rows` lists, one list for each patch.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { patchVocabulary } from "../../internal/pascalReviewText.ts"
import { Patch } from "./Patch.value.ts"

/**
 * A group's distinct patches, as the text the group holds
 *
 * **Details**
 *
 * A group's `patch` text: its distinct patches, as JSON.
 *
 * @category models
 */
export const GroupPatches = S.String.pipe(
  S.decodeTo(S.String, patchVocabulary),
  S.decodeTo(Patch.pipe(S.Array, S.fromJsonString)),
  $I.annotate("GroupPatches", {
    description: "A group's distinct patches, as the text the group holds"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    encodeEffect: S.encodeEffect(schema),
    encodeOption: S.encodeOption(schema)
  }))
)
export type GroupPatches = typeof GroupPatches.Type
export declare namespace GroupPatches {
  /**
   * The `GroupPatches` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}
