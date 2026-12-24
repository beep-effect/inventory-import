/**
 * What one act on a group does to its rows, as the group's state and the command that decides it hold it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { patchVocabulary } from "../internal/pascalReviewText.ts"

/**
 * What one act on a group does to each of its rows, as one text
 *
 * **Details**
 *
 * What one act on a group does to each of its rows, as one text: the field it fills and with what, or that the rows
 * are left out. No rule reads inside it.
 *
 * @see {@link Patch.Encoded} for the patch supplied as a string
 * @category models
 */
export const Patch = S.String.pipe(
  S.decodeTo(S.String.check(S.isMaxLength(10_000)), patchVocabulary),
  $I.annotate("Patch", {
    description: "What one act on a group does to each of its rows, as one text"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type Patch = typeof Patch.Type
export declare namespace Patch {
  /**
   * The `Patch` shape as it is encoded.
   *
   * @see {@link Patch} for the schema that checks the patch supplied as a string
   * @category models
   */
  export type Encoded = string
}
