/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * `common` `unescapeString`: resolve backslash escapes and character
 * references into the literal characters they stand for. Used by link
 * destinations, link titles and fenced-code info strings.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Str from "effect/String"

import { replaceWith } from "@beep/utils/Str"

import { decodeEntity } from "./entities.ts"

/**
 * Defines the punctuation set a backslash may escape, per the spec.
 *
 * **Details**
 *
 * This is a regular-expression character class, ready to embed in a pattern.
 *
 * **Example** (Match escapable punctuation)
 *
 * ```ts
 * import { ESCAPABLE } from "./unescape.ts"
 *
 * const punctuation = new RegExp(`^${ESCAPABLE}$`)
 * void (punctuation.test("*"))
 * void (punctuation.test("a"))
 * ```
 *
 * @category constants
 */
export const ESCAPABLE = "[!\"#$%&'()*+,./:;<=>?@[\\\\\\]^_`{|}~-]"

/**
 * Matches one entity, in each of the three spec forms.
 *
 * **Details**
 *
 * This regular-expression source recognizes hexadecimal, decimal and named
 * character references with a terminating semicolon. Use case-insensitive
 * matching to recognize uppercase letters in hexadecimal and named references.
 *
 * **Example** (Recognize the three character-reference forms)
 *
 * ```ts
 * import { ENTITY } from "./unescape.ts"
 *
 * const entity = new RegExp(`^${ENTITY}$`, "i")
 * void (entity.test("&#x41;"))
 * void (entity.test("&#65;"))
 * void (entity.test("&amp;"))
 * void (entity.test("&amp"))
 * ```
 *
 * @category constants
 */
export const ENTITY = "&(?:#x[a-f0-9]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});"

const reBackslashOrAmp = /[\\&]/
const reEntityOrEscapedChar = new RegExp(`\\\\${ESCAPABLE}|${ENTITY}`, "gi")

const unescapeChar = (source: string): string => {
  if (Str.startsWith("\\")(source)) {
    return Str.slice(1, 2)(source)
  }
  // An entity this engine cannot decode yet stays literal (see entities.ts).
  return O.getOrElse(decodeEntity(source), () => source)
}

/**
 * Replaces every backslash escape and character reference with its literal.
 *
 * **When to use**
 *
 * Use to resolve escapes in link destinations, link titles and fenced-code info strings.
 *
 * **Gotchas**
 *
 * Only punctuation in {@link ESCAPABLE} can be backslash-escaped. A character
 * reference this engine cannot decode stays literal.
 *
 * **Example** (Resolve escapes and preserve unknown references)
 *
 * ```ts
 * import { unescapeString } from "./unescape.ts"
 *
 * void (unescapeString("\\* &amp; &#65; &#x42;"))
 * void (unescapeString("\\q &unknown;"))
 * ```
 *
 * @category converting
 */
export const unescapeString = (source: string): string =>
  reBackslashOrAmp.test(source) ? replaceWith(source, reEntityOrEscapedChar, unescapeChar) : source
