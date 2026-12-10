/**
 * The clean-ups the composer, the stringifier and the rules make to source text, each a schema's transformation, and
 * the blank-line test they share.
 *
 * Whitespace here is what JavaScript's `String.prototype.trim` removes; the edge clean-ups and {@link isBlank} must
 * keep reading the same set, or a line one of them calls blank another reads as content.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { defect } from "@beep/utils/Defect"

/** Source text with whitespace removed from both ends. */
const Trimmed = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.trim()),
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

/** Source text with whitespace removed from its start. */
const TrimmedStart = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.transform({ decode: Str.replace(/^\s+/, ""), encode: identity })),
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

/** Source text with whitespace removed from its end. */
const TrimmedEnd = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.transform({ decode: Str.replace(/\s+$/, ""), encode: identity })),
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

/** Text in capitals, as YAML escapes and diagnostics spell hexadecimal digits. */
const Capitals = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.toUpperCase()),
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

/** Text in small letters, as the truthy rule compares spellings. */
const SmallLetters = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

/**
 * The text with whitespace removed from both ends.
 *
 * **When to use**
 *
 * Use it where a scalar's or a directive's source is read for its content, not its layout.
 *
 * **Details**
 *
 * Decodes through a schema whose transformation is `SchemaTransformation.trim()`; the decode cannot fail, so a
 * failure would be a defect.
 *
 * **Example** (Trim a directive line)
 *
 * ```ts
 * import { trimmed } from "./text.ts"
 *
 * trimmed("  %YAML 1.2  ") // => "%YAML 1.2"
 * ```
 *
 * @category transformations
 */
export const trimmed = (text: string): string =>
  Result.match(Trimmed.decodeResult(text), { onFailure: defect, onSuccess: identity })

/**
 * The text with whitespace removed from its start.
 *
 * **When to use**
 *
 * Use it to read the first indicator of a block scalar's header past its indentation.
 *
 * **Details**
 *
 * Whitespace is the set `\s` matches, the set `String.prototype.trimStart` removes.
 *
 * **Example** (Read past indentation)
 *
 * ```ts
 * import { trimmedStart } from "./text.ts"
 *
 * trimmedStart("  |-\n") // => "|-\n"
 * ```
 *
 * @category transformations
 */
export const trimmedStart = (text: string): string =>
  Result.match(TrimmedStart.decodeResult(text), { onFailure: defect, onSuccess: identity })

/**
 * The text with whitespace removed from its end.
 *
 * **When to use**
 *
 * Use it where trailing spaces and line breaks after content carry no meaning, as after a directive's comment is cut.
 *
 * **Details**
 *
 * Whitespace is the set `\s` matches, the set `String.prototype.trimEnd` removes.
 *
 * **Example** (Drop trailing spaces)
 *
 * ```ts
 * import { trimmedEnd } from "./text.ts"
 *
 * trimmedEnd("%TAG ! tag:x,2000:  ") // => "%TAG ! tag:x,2000:"
 * ```
 *
 * @category transformations
 */
export const trimmedEnd = (text: string): string =>
  Result.match(TrimmedEnd.decodeResult(text), { onFailure: defect, onSuccess: identity })

/**
 * The text in capitals.
 *
 * **When to use**
 *
 * Use it to spell hexadecimal digits in an escape or a code point as YAML and the diagnostics write them.
 *
 * **Details**
 *
 * Decodes through a schema whose transformation is `SchemaTransformation.toUpperCase()`.
 *
 * **Example** (Spell a code point)
 *
 * ```ts
 * import { capitals } from "./text.ts"
 *
 * capitals((255).toString(16)) // => "FF"
 * ```
 *
 * @category transformations
 */
export const capitals = (text: string): string =>
  Result.match(Capitals.decodeResult(text), { onFailure: defect, onSuccess: identity })

/**
 * The text in small letters.
 *
 * **When to use**
 *
 * Use it to compare a spelling without regard to case, as the truthy rule compares `True` with `true`.
 *
 * **Details**
 *
 * Decodes through a schema whose transformation is `SchemaTransformation.toLowerCase()`.
 *
 * **Example** (Fold a truthy spelling)
 *
 * ```ts
 * import { smallLetters } from "./text.ts"
 *
 * smallLetters("TRUE") // => "true"
 * ```
 *
 * @category transformations
 */
export const smallLetters = (text: string): string =>
  Result.match(SmallLetters.decodeResult(text), { onFailure: defect, onSuccess: identity })

/**
 * Whether the text holds only whitespace, or nothing.
 *
 * **When to use**
 *
 * Use it to tell a blank line or a whitespace token from one that holds content.
 *
 * **Details**
 *
 * Whitespace is the set `\s` matches, so a text is blank exactly when trimming it leaves nothing.
 *
 * **Example** (Tell a blank line from content)
 *
 * ```ts
 * import { isBlank } from "./text.ts"
 *
 * isBlank(" \t") // => true
 * isBlank(" a ") // => false
 * ```
 *
 * @category predicates
 */
export const isBlank = (text: string): boolean => /^\s*$/.test(text)

/**
 * Renders structured scalar values as compact JSON for key comparison and display.
 *
 * **Example** (Render a structured key)
 *
 * ```ts
 * import { scalarText } from "./text.ts"
 *
 * scalarText({ port: 80 }) // => '{"port":80}'
 * ```
 *
 * @category transformations
 */
export const scalarText = (value: unknown): string =>
  P.isBigInt(value) || P.isFunction(value) ? value.toString() : Inspectable.toStringUnknown(value, 0)
