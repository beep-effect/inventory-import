/**
 * The file name recorded when an import is staged.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../../internal/identity.ts"

/**
 * The staged file's name, trimmed when decoded and required to contain a value.
 *
 * The decoder trims before the non-empty check. The prover models the length check and treats the
 * resulting name as an opaque string.
 *
 * @category models
 * @since 0.0.0
 */
export const StagedFileName = S.String.pipe(S.decodeTo(S.NonEmptyString, SchemaTransformation.trim()), $I.annotate("StagedFileName", {
  description: "The staged file's name"
}))

/** The staged file's name as decoded. */
export type StagedFileName = typeof StagedFileName.Type

/** The staged file's name on the wire. */
export declare namespace StagedFileName {
  export type Encoded = string
}
