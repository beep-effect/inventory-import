/**
 * The file name recorded when an import is staged.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../../internal/identity.ts"

/**
 * The staged file's name
 *
 * **Details**
 *
 * The decoder trims before the non-empty check. The prover models the length check and treats the
 * resulting name as an opaque string.
 *
 *
 *
 * @see {@link StagedFileName.Encoded} for the staged file name supplied as a string
 * @category models
 */
export const StagedFileName = S.String.pipe(
  S.decodeTo(S.NonEmptyString, SchemaTransformation.trim()),
  $I.annotate("StagedFileName", {
    description: "The staged file's name"
  })
)

export type StagedFileName = typeof StagedFileName.Type

export declare namespace StagedFileName {
  /**
   * The `StagedFileName` shape as it is encoded.
   *
   * @see {@link StagedFileName} for the schema that checks the staged file name supplied as a string
   * @category models
   */
  export type Encoded = string
}
