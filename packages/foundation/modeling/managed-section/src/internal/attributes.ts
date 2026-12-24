/**
 * Attribute name and value validation and linear parsing for BEGIN markers.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./identity.ts"

/**
 * The attribute name grammar. No leading digit, underscore or dash.
 *
 * **Example** (Check the first character of an attribute name)
 *
 * ```ts
 * import { ATTRIBUTE_NAME_PATTERN } from "./attributes.ts"
 *
 * ATTRIBUTE_NAME_PATTERN.test("owner-id") // => true
 * ATTRIBUTE_NAME_PATTERN.test("_owner") // => false
 * ```
 *
 * @category constants
 */
export const ATTRIBUTE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_-]*$/

/**
 * An attribute name accepted by the existing marker renderer grammar.
 *
 * **Example** (Validate an attribute name with its schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { AttributeName } from "./attributes.ts"
 *
 * const valid = S.is(AttributeName)
 * valid("owner-id") // => true
 * valid("9owner") // => false
 * ```
 *
 * @see {@link AttributeName.Encoded} for the attribute name supplied as a string
 * @category models
 */
export const AttributeName = S.String.check(
  S.isPattern(ATTRIBUTE_NAME_PATTERN, {
    description:
      "An ASCII letter followed by ASCII letters, digits, underscores or hyphens, with JavaScript dollar-anchor semantics.",
    message:
      "Expected an attribute name starting with an ASCII letter, followed by ASCII letters, digits, underscores or hyphens"
  })
).pipe(
  $I.annotate("AttributeName", {
    description: "An attribute name accepted by the existing marker renderer grammar."
  })
)

export type AttributeName = typeof AttributeName.Type

export declare namespace AttributeName {
  /**
   * `AttributeName` as it is encoded.
   *
   * @see {@link AttributeName} for the schema that checks the attribute name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * An attribute value that can be rendered verbatim inside double quotes.
 *
 * **Example** (Validate values that render verbatim)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { AttributeValue } from "./attributes.ts"
 *
 * const valid = S.is(AttributeValue)
 * valid("Ada") // => true
 * valid('Ada"') // => false
 * ```
 *
 * @see {@link AttributeValue.Encoded} for the attribute value supplied as a string
 * @category models
 */
export const AttributeValue = S.String.check(
  S.isPattern(/^(?![\s\S]*["\r\n])/, {
    description:
      "Text rendered verbatim inside double quotes, excluding double quotes, carriage returns and line feeds.",
    message: "Expected an attribute value without double quotes, carriage returns or line feeds"
  })
).pipe(
  $I.annotate("AttributeValue", {
    description: "An attribute value that can be rendered verbatim inside double quotes."
  })
)

export type AttributeValue = typeof AttributeValue.Type

export declare namespace AttributeValue {
  /**
   * `AttributeValue` as it is encoded.
   *
   * @see {@link AttributeValue} for the schema that checks the attribute value supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * True when a name satisfies the renderer's original grammar.
 *
 * **Example** (Reject a leading dash in an attribute name)
 *
 * ```ts
 * import { isValidAttributeName } from "./attributes.ts"
 *
 * isValidAttributeName("owner-id") // => true
 * isValidAttributeName("-owner") // => false
 * ```
 *
 * @category predicates
 */
export const isValidAttributeName = S.is(AttributeName)

/**
 * True when a value can appear inside an attribute's double quotes verbatim.
 *
 * **Example** (Reject a line break in an attribute value)
 *
 * ```ts
 * import { isValidAttributeValue } from "./attributes.ts"
 *
 * isValidAttributeValue("Ada") // => true
 * isValidAttributeValue("Ada\nLovelace") // => false
 * ```
 *
 * @category predicates
 */
export const isValidAttributeValue = S.is(AttributeValue)

const isNameStart = (char: string | undefined): boolean =>
  P.isString(char) && ((char >= "A" && char <= "Z") || (char >= "a" && char <= "z"))

const isNameChar = (char: string | undefined): boolean =>
  isNameStart(char) || (P.isString(char) && char >= "0" && char <= "9") || char === "_" || char === "-"

const isSeparator = (char: string | undefined): boolean => char === " " || char === "\t"

const isLineBreak = (char: string | undefined): boolean => char === "\n" || char === "\r"

const REFUSED_INDEX = -1

const skipWhile = (options: {
  readonly run: string
  readonly index: number
  readonly accepts: (char: string | undefined) => boolean
}): number => {
  let cursor = options.index
  while (cursor < options.run.length && options.accepts(options.run[cursor])) {
    cursor += 1
  }
  return cursor
}

const nonTrailingSeparatorEnd = (options: { readonly run: string; readonly index: number }): number => {
  if (!isSeparator(options.run[options.index])) {
    return REFUSED_INDEX
  }
  const end = skipWhile({ run: options.run, index: options.index, accepts: isSeparator })
  return end >= options.run.length ? REFUSED_INDEX : end
}

const nameEnd = (options: { readonly run: string; readonly index: number }): number =>
  isNameStart(options.run[options.index])
    ? skipWhile({ run: options.run, index: options.index + 1, accepts: isNameChar })
    : REFUSED_INDEX

const opensValue = (options: { readonly run: string; readonly index: number }): boolean =>
  options.index + 1 < options.run.length && options.run[options.index] === "=" && options.run[options.index + 1] === '"'

const closingQuoteRefusingLineBreaks = (options: { readonly run: string; readonly index: number }): number => {
  for (let cursor = options.index; cursor < options.run.length; cursor += 1) {
    const char = options.run[cursor]
    if (char === '"') {
      return cursor
    }
    if (isLineBreak(char)) {
      return REFUSED_INDEX
    }
  }
  return REFUSED_INDEX
}

const readPair = (options: {
  readonly run: string
  readonly index: number
  readonly attributes: Record<string, string>
}): number => {
  const end = nameEnd({ run: options.run, index: options.index })
  if (end === REFUSED_INDEX || !opensValue({ run: options.run, index: end })) {
    return REFUSED_INDEX
  }
  const close = closingQuoteRefusingLineBreaks({ run: options.run, index: end + 2 })
  if (close === REFUSED_INDEX) {
    return REFUSED_INDEX
  }
  const name = Str.slice(options.index, end)(options.run)
  if (R.has(options.attributes, name)) {
    return REFUSED_INDEX
  }
  R.assignProperty(options.attributes, name, Str.slice(end + 2, close)(options.run))
  return close + 1
}

const readNextPair = (options: {
  readonly run: string
  readonly index: number
  readonly attributes: Record<string, string>
}): number => {
  const start = nonTrailingSeparatorEnd({ run: options.run, index: options.index })
  return start === REFUSED_INDEX
    ? REFUSED_INDEX
    : readPair({ run: options.run, index: start, attributes: options.attributes })
}

const walkAttributeRun = (run: string): Record<string, string> | undefined => {
  if (Str.isEmpty(run)) {
    return undefined
  }
  const attributes: Record<string, string> = R.empty<string, string>()
  let index = readPair({ run, index: 0, attributes })
  while (index !== REFUSED_INDEX && index < run.length) {
    index = readNextPair({ run, index, attributes })
  }
  return index === REFUSED_INDEX ? undefined : attributes
}

/**
 * Parse a captured attribute run, or refuse it.
 *
 * **Details**
 *
 * `none` means the run is not a valid attribute run and the line carrying
 * it is **not a marker** — it is ordinary content. That covers a mangled pair
 * and a name declared twice: two values for one name is two intentions for one
 * attribute, and any choice between them would be a guess.
 *
 * Document order is preserved: the returned record's insertion order is the
 * order the pairs appear in the marker.
 *
 * A hand-rolled single pass rather than a validating regex: the run comes off
 * an untrusted document line, and the natural `(pair)(sep pair)*$` pattern
 * backtracks polynomially on hostile near-misses. This walk touches each
 * character exactly once, so a megabyte of adversarial line costs a megabyte
 * of work.
 *
 * **Example** (Read attribute pairs and refuse duplicate names)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { parseAttributeRun } from "./attributes.ts"
 *
 * const attributes = parseAttributeRun('owner="Ada" mode="strict"')
 * const duplicated = parseAttributeRun('owner="Ada" owner="Grace"')
 * void O.isSome(attributes)
 * void O.isNone(duplicated)
 * ```
 *
 * @category converting
 */
export const parseAttributeRun = (run: string): O.Option<Record<string, string>> =>
  O.fromUndefinedOr(walkAttributeRun(run))
