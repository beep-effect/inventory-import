/**
 * A text read without the spaces around it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../internal/identity.ts"

/**
 * A text read without the spaces around it.
 *
 * **Details**
 *
 * A typed operand, an unquoted item of an address's list.
 *
 * @see {@link Trimmed.Encoded} for the trimmed supplied as a string
 * @category models
 */
export const Trimmed = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  $I.annotate("Trimmed", { description: "A text read without the spaces around it." })
)

export type Trimmed = typeof Trimmed.Type

export declare namespace Trimmed {
  /**
   * `Trimmed` encoded: the text as typed.
   *
   * @see {@link Trimmed} for the schema that checks the trimmed supplied as a string
   * @category models
   */
  export type Encoded = string
}
