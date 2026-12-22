/**
 * A text read in upper case, whatever case it was written in.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../internal/identity.ts"

/**
 * A text read in upper case.
 *
 * **Details**
 *
 * An element's tag name, which a document may spell either way.
 *
 * @see {@link UpperCased.Encoded} for the upper cased supplied as a string
 * @category models
 */
export const UpperCased = S.String.pipe(
  S.decode(SchemaTransformation.toUpperCase()),
  $I.annotate("UpperCased", { description: "A text read in upper case." })
)

export type UpperCased = typeof UpperCased.Type

export declare namespace UpperCased {
  /**
   * `UpperCased` encoded: the text as written.
   *
   * @see {@link UpperCased} for the schema that checks the upper cased supplied as a string
   * @category models
   */
  export type Encoded = string
}
