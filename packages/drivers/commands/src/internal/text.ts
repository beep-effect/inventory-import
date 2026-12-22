/**
 * The text clean-ups the command helpers share: a word in lower case, so a match ignores case, and text without its
 * surrounding whitespace.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

/**
 * Text in lower case, so a match against it ignores case.
 *
 * **Example** (Lower a flag)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { LowerCaseText } from "./text.ts"
 *
 * O.isSome(LowerCaseText.decodeOption("--TOKEN"))
 * // => true
 * ```
 *
 * @see {@link LowerCaseText.Encoded} for the input string before conversion to lower case
 * @category models
 */
export const LowerCaseText = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("LowerCaseText", { description: "Text in lower case, so a match against it ignores case." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

export type LowerCaseText = typeof LowerCaseText.Type

export declare namespace LowerCaseText {
  /**
   * {@link LowerCaseText} as it is encoded.
   *
   * @see {@link LowerCaseText} for the schema that converts the input to lower case on decode
   * @category models
   */
  export type Encoded = string
}

/**
 * Each text in lower case, so a match against them ignores case; a text that does not lower is left out.
 *
 * **Example** (Lower a list of flags)
 *
 * ```ts
 * import { lowerCased } from "./text.ts"
 *
 * lowerCased(["--TOKEN", "--Password"])
 * // => ["--token", "--password"]
 * ```
 *
 * @category combinators
 */
export const lowerCased = (texts: ReadonlyArray<string>): ReadonlyArray<string> => {
  const decoded = A.map(texts, (text) => LowerCaseText.decodeOption(text))
  return A.getSomes(decoded)
}

/** Whitespace at either edge of a text, line breaks included. */
const EDGE_WHITESPACE = /^\s+|\s+$/g

/**
 * The text without the whitespace at its two edges.
 *
 * **Example** (Strip a trailing newline)
 *
 * ```ts
 * import { stripEdges } from "./text.ts"
 *
 * stripEdges("  v1.2.3\n")
 * // => "v1.2.3"
 * ```
 *
 * @category combinators
 */
export const stripEdges = (text: string): string => Str.replace(EDGE_WHITESPACE, "")(text)

/**
 * Whether the text holds anything but whitespace.
 *
 * **Example** (Tell a blank line from a full one)
 *
 * ```ts
 * import { hasText } from "./text.ts"
 *
 * hasText(" \n")
 * // => false
 * ```
 *
 * @category predicates
 */
export const hasText = (text: string): boolean => /\S/.test(text)
