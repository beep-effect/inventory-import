/**
 * Texts the table reads in one spelling: a key pressed in either case, a tag name, a typed operand without its
 * surrounding spaces, and a text that holds only spaces.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../internal/identity.ts"

/**
 * A text read in lower case: a key pressed with or without Shift ("Z" is "z"), a label inside a sentence.
 *
 * @category models
 */
export const LowerCased = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("LowerCased", { description: "A text read in lower case." })
)

/**
 * Runtime type of {@link LowerCased}.
 *
 * @category models
 */
export type LowerCased = typeof LowerCased.Type

/**
 * Companion namespace for {@link LowerCased}.
 *
 * @category type-level
 */
export declare namespace LowerCased {
  /**
   * Encoded form of {@link LowerCased}: the text as written.
   *
   * @category type-level
   */
  export type Encoded = string
}

/**
 * A text read in upper case: an element's tag name, which a document may spell either way.
 *
 * @category models
 */
export const UpperCased = S.String.pipe(
  S.decode(SchemaTransformation.toUpperCase()),
  $I.annotate("UpperCased", { description: "A text read in upper case." })
)

/**
 * Runtime type of {@link UpperCased}.
 *
 * @category models
 */
export type UpperCased = typeof UpperCased.Type

/**
 * Companion namespace for {@link UpperCased}.
 *
 * @category type-level
 */
export declare namespace UpperCased {
  /**
   * Encoded form of {@link UpperCased}: the text as written.
   *
   * @category type-level
   */
  export type Encoded = string
}

/**
 * A text read without the spaces around it: a typed operand, an unquoted item of an address's list.
 *
 * @category models
 */
export const Trimmed = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  $I.annotate("Trimmed", { description: "A text read without the spaces around it." })
)

/**
 * Runtime type of {@link Trimmed}.
 *
 * @category models
 */
export type Trimmed = typeof Trimmed.Type

/**
 * Companion namespace for {@link Trimmed}.
 *
 * @category type-level
 */
export declare namespace Trimmed {
  /**
   * Encoded form of {@link Trimmed}: the text as typed.
   *
   * @category type-level
   */
  export type Encoded = string
}

/**
 * A text that holds nothing but spaces, or nothing at all: a box left blank.
 *
 * @category models
 */
export const BlankText = S.String.check(S.isPattern(/^\s*$/u)).pipe(
  $I.annotate("BlankText", { description: "A text that holds nothing but spaces, or nothing at all." })
)

/**
 * Runtime type of {@link BlankText}.
 *
 * @category models
 */
export type BlankText = typeof BlankText.Type

/**
 * Companion namespace for {@link BlankText}.
 *
 * @category type-level
 */
export declare namespace BlankText {
  /**
   * Encoded form of {@link BlankText}.
   *
   * @category type-level
   */
  export type Encoded = string
}
