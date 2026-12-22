/**
 * A text read in lower case, whatever case it was typed in.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../internal/identity.ts"

/**
 * A text read in lower case.
 *
 * **Details**
 *
 * A key pressed with or without Shift ("Z" is "z"), a label inside a sentence.
 *
 * @see {@link LowerCased.Encoded} for the lower cased supplied as a string
 * @category models
 */
export const LowerCased = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("LowerCased", { description: "A text read in lower case." })
)

export type LowerCased = typeof LowerCased.Type

export declare namespace LowerCased {
  /**
   * `LowerCased` encoded: the text as written.
   *
   * @see {@link LowerCased} for the schema that checks the lower cased supplied as a string
   * @category models
   */
  export type Encoded = string
}
