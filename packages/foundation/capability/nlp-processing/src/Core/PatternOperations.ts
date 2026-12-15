/**
 * Small operations on pattern elements and their bracket form: telling element kinds apart, reading an element's
 * choices, and splitting or joining the choices of a `[A|B]` string.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type {
  EntityPatternElement,
  LiteralPatternElement,
  POSPatternElement,
  PatternElement
} from "./Pattern.schema.ts"
import { Pattern } from "./Pattern.schema.ts"

/**
 * Whether a pattern element matches part-of-speech tags.
 *
 * **Example** (Checking for a POS element)
 *
 * ```ts
 * import { pos } from "@beep/nlp-processing/Core/PatternBuilders"
 * import { isPOSElement } from "@beep/nlp-processing/Core/PatternOperations"
 *
 * isPOSElement(pos("NOUN")) // => true
 * ```
 *
 * @category predicates
 */
export const isPOSElement: (element: PatternElement) => element is POSPatternElement = Pattern.POS.is

/**
 * Whether a pattern element matches entity types.
 *
 * **Example** (Checking for an entity element)
 *
 * ```ts
 * import { entity } from "@beep/nlp-processing/Core/PatternBuilders"
 * import { isEntityElement } from "@beep/nlp-processing/Core/PatternOperations"
 *
 * isEntityElement(entity("DATE")) // => true
 * ```
 *
 * @category predicates
 */
export const isEntityElement: (element: PatternElement) => element is EntityPatternElement = Pattern.Entity.is

/**
 * Whether a pattern element matches literal words.
 *
 * **Example** (Checking for a literal element)
 *
 * ```ts
 * import { pos } from "@beep/nlp-processing/Core/PatternBuilders"
 * import { isLiteralElement } from "@beep/nlp-processing/Core/PatternOperations"
 *
 * isLiteralElement(pos("NOUN")) // => false
 * ```
 *
 * @category predicates
 */
export const isLiteralElement: (element: PatternElement) => element is LiteralPatternElement = Pattern.Literal.is

/**
 * The choices a pattern element may match, the empty choice included.
 *
 * **Example** (Reading an element's choices)
 *
 * ```ts
 * import { optionalPos } from "@beep/nlp-processing/Core/PatternBuilders"
 * import { extractElementValues } from "@beep/nlp-processing/Core/PatternOperations"
 *
 * extractElementValues(optionalPos("DET")) // => ["", "DET"]
 * ```
 *
 * @category getters
 */
export const extractElementValues = (element: PatternElement): ReadonlyArray<string> => element.value

/**
 * The text between a bracket string's brackets, or none when the text is not wrapped in both brackets.
 *
 * **Example** (Reading inside the brackets)
 *
 * ```ts
 * import { extractBracketContent } from "@beep/nlp-processing/Core/PatternOperations"
 *
 * extractBracketContent("[ADJ|NOUN]")._tag // => "Some"
 * extractBracketContent("ADJ]")._tag // => "None"
 * ```
 *
 * @category converting
 */
export const extractBracketContent = (value: string): O.Option<string> =>
  pipe(
    value,
    O.liftPredicate((text: string) => Str.startsWith("[")(text) && Str.endsWith("]")(text)),
    O.map(Str.slice(1, -1))
  )

// The whitespace and line terminators at either end of a choice: what `String.prototype.trim` removes, since `\s`
// matches the same characters.
const surroundingWhitespace = /^\s+|\s+$/gu

/**
 * Splits bracket content on `|` into its choices, each trimmed of surrounding whitespace.
 *
 * **Example** (Splitting choices)
 *
 * ```ts
 * import { splitBracketValues } from "@beep/nlp-processing/Core/PatternOperations"
 *
 * splitBracketValues("ADJ | NOUN") // => ["ADJ", "NOUN"]
 * ```
 *
 * @category converting
 */
export const splitBracketValues = (content: string): ReadonlyArray<string> =>
  pipe(content, Str.split("|"), A.map(Str.replace(surroundingWhitespace, "")))

/**
 * Joins choices into a bracket string.
 *
 * **Example** (Joining choices)
 *
 * ```ts
 * import { joinBracketValues } from "@beep/nlp-processing/Core/PatternOperations"
 *
 * joinBracketValues(["", "the"]) // => "[|the]"
 * ```
 *
 * @category formatting
 */
export const joinBracketValues = (values: ReadonlyArray<string>): string => `[${A.join(values, "|")}]`
