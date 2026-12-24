/**
 * TextAnchor - the canonical, domain-agnostic "where in the source text" value.
 *
 * **Details**
 *
 * A `TextAnchor` pins a piece of derived knowledge to a half-open character range
 * of a source document, plus the exact quoted substring. It is pure provenance
 * substrate: no confidence, no claim semantics, no judgement — those belong to
 * the consuming slice. Char offsets are model-stable and re-sliceable: given the
 * source text, `text.slice(startChar, endChar)` should reproduce `quote`.
 *
 * @packageDocumentation
 */

import { dual, identity } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { $I } from "./internal/identity.ts"

const isNonNegativeInt = S.is(S.Natural)
const isHighSurrogate = Num.between({ minimum: 0xd800, maximum: 0xdbff })
const isLowSurrogate = Num.between({ minimum: 0xdc00, maximum: 0xdfff })

/**
 * The field schemas of a {@link TextAnchor}.
 *
 * **Details**
 *
 * Exported so consumers can spread them into a richer value object (for
 * example, an evidence span that adds a confidence) without re-declaring the
 * offset shape.
 *
 * **Example** (Spreading fields into schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import * as Struct from "effect/Struct"
 * import { TextAnchorFields, TextAnchorWidthCheck } from "@beep/text/TextAnchor"
 *
 * const Span = S.Struct({ ...TextAnchorFields }).check(TextAnchorWidthCheck)
 * Struct.keys(Span.fields) // => ["startChar", "endChar", "quote"]
 * ```
 *
 * @category constants
 */
export const TextAnchorFields = {
  startChar: S.Natural.pipe(
    $I.annotate("StartChar", {
      description: "Inclusive start character offset into the source text."
    }),
    S.annotateKey({
      description: "Inclusive start character offset into the source text."
    })
  ),
  endChar: S.Natural.pipe(
    $I.annotate("EndChar", {
      description: "Exclusive end character offset into the source text."
    }),
    S.annotateKey({
      description: "Exclusive end character offset into the source text."
    })
  ),
  quote: S.NonEmptyString.pipe(
    $I.annotate("Quote", {
      description: "Exact quoted substring; source.slice(startChar, endChar) should reproduce it."
    }),
    S.annotateKey({
      description: "Exact quoted substring; source.slice(startChar, endChar) should reproduce it."
    })
  )
}

class TextAnchorStruct extends S.Opaque<TextAnchorStruct, { readonly brand: unique symbol }>()(
  S.Struct(TextAnchorFields).pipe(
    $I.annotate("TextAnchorStruct", {
      description: "Internal structural base for a half-open UTF-16 text range and its exact quote."
    })
  )
) {}

const hasConsistentTextAnchorWidth = (anchor: {
  readonly endChar: number
  readonly quote: string
  readonly startChar: number
}): boolean => anchor.startChar < anchor.endChar && anchor.endChar - anchor.startChar === Str.length(anchor.quote)

/**
 * Reusable cross-field check for schemas that flatten {@link TextAnchorFields}.
 *
 * **Example** (Checking flattened anchor schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TextAnchorFields, TextAnchorWidthCheck } from "@beep/text/TextAnchor"
 *
 * const FlatAnchor = S.Struct(TextAnchorFields).check(TextAnchorWidthCheck)
 * S.is(FlatAnchor)({ startChar: 0, endChar: 4, quote: "fact" }) // => true
 * ```
 *
 * @category constants
 */
export const TextAnchorWidthCheck = S.makeFilter(
  (anchor: { readonly endChar: number; readonly quote: string; readonly startChar: number }) =>
    hasConsistentTextAnchorWidth(anchor)
      ? undefined
      : "Expected endChar - startChar to equal the non-empty quote's UTF-16 code-unit length.",
  {
    title: "Text Anchor Width",
    description: "Checks that a non-empty half-open anchor range has the same UTF-16 width as its quote."
  }
)

/**
 * Tests whether an offset falls between complete UTF-16 code points.
 *
 * **Details**
 *
 * Zero and the source-text length are valid boundaries. An offset between the
 * high and low surrogates of one supplementary code point is not.
 *
 * @category predicates
 */
export const isUtf16Boundary: {
  /**
   * Data-last: boundary offset first, giving a predicate over source text.
   *
   * **Example** (Check a surrogate pair boundary in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { isUtf16Boundary } from "@beep/text/TextAnchor"
   *
   * pipe("A😀B", isUtf16Boundary(1)) // => true
   * pipe("A😀B", isUtf16Boundary(2)) // => false
   * ```
   */
  (boundary: number): (sourceText: string) => boolean
  /**
   * Data-first: source text and boundary offset in one call.
   *
   * **Example** (Surrogate pair boundary checks)
   *
   * ```ts
   * import { isUtf16Boundary } from "@beep/text/TextAnchor"
   *
   * const sourceText = "A😀B"
   * isUtf16Boundary(sourceText, 1) // => true
   * isUtf16Boundary(sourceText, 2) // => false
   * isUtf16Boundary(sourceText, 3) // => true
   * ```
   */
  (sourceText: string, boundary: number): boolean
} = dual(2, (sourceText: string, boundary: number): boolean => {
  const splitsSurrogatePair =
    O.exists(Str.charCodeAt(sourceText, boundary - 1), isHighSurrogate) &&
    O.exists(Str.charCodeAt(sourceText, boundary), isLowSurrogate)
  return isNonNegativeInt(boundary) && Num.isLessThanOrEqualTo(boundary, Str.length(sourceText)) && !splitsSurrogatePair
})

const TextAnchorSchema = TextAnchorStruct.mapFields(identity).check(TextAnchorWidthCheck)

/**
 * A non-empty half-open character range [startChar, endChar) whose UTF-16 width equals its exact quote.
 *
 * **Example** (Decoding a TextAnchor)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 *
 * const anchor = Effect.runSync(
 *   TextAnchor.decodeEffect({
 *     startChar: 0,
 *     endChar: 14,
 *     quote: "a claimed fact"
 *   })
 * )
 * anchor.quote // => "a claimed fact"
 * ```
 *
 * @see {@link TextAnchor.Encoded} for fields such as `startChar` and `endChar`
 * @category models
 */
export class TextAnchor extends S.Class<TextAnchor, { readonly brand: unique symbol }>($I.id("TextAnchor"))(
  TextAnchorSchema,
  {
    toCodecArbitrary: (): SchemaAST.Link =>
      S.link<TextAnchor>()(
        S.Struct({
          startChar: S.Natural.check(S.isLessThanOrEqualTo(10_000)),
          quote: S.NonEmptyString.check(S.isMaxLength(256))
        }),
        SchemaTransformation.transform({
          decode: (value) =>
            TextAnchor.make({ ...value, endChar: S.Natural.make(value.startChar + Str.length(value.quote)) }),
          encode: identity
        })
      ),
    description: "A non-empty half-open character range [startChar, endChar) whose UTF-16 width equals its exact quote."
  }
) {
  /**
   * Whether an anchor is internally consistent without needing the source text:
   * a non-empty half-open range whose width equals the quote length.
   *
   * **Example** (Checking internal consistency)
   *
   * ```ts
   * import { TextAnchor } from "@beep/text/TextAnchor"
   *
   * TextAnchor.isInternallyConsistent({ startChar: 0, endChar: 4, quote: "fact" }) // => true
   * ```
   *
   * @category predicates
   */
  static readonly isInternallyConsistent = (
    anchor: Pick<TextAnchor.Encoded, "startChar" | "endChar" | "quote">
  ): boolean => hasConsistentTextAnchorWidth(anchor)

  static readonly is = S.is(TextAnchor)
  static readonly decodeEffect = S.decodeEffect(TextAnchor)
  static readonly decodeUnknownResult = S.decodeUnknownResult(TextAnchor)
  static readonly decodeResult = S.decodeResult(TextAnchor)
  static readonly encodeUnknownResult = S.encodeUnknownResult(TextAnchor)
  static readonly equivalence = S.toEquivalence(TextAnchor)
}

export declare namespace TextAnchor {
  /**
   * Wire shape of a {@link TextAnchor}.
   *
   * @see {@link TextAnchor} for the schema that checks fields such as `startChar` and `endChar`
   * @category models
   */
  export interface Encoded {
    readonly startChar: number
    readonly endChar: number
    readonly quote: string
  }
}

/**
 * Whether an anchor is internally consistent without needing the source text.
 *
 * **Example** (Matching width and quote)
 *
 * ```ts
 * import { isInternallyConsistent } from "@beep/text/TextAnchor"
 *
 * isInternallyConsistent({ startChar: 0, endChar: 4, quote: "fact" }) // => true
 * ```
 *
 * @category predicates
 */
export const isInternallyConsistent = TextAnchor.isInternallyConsistent
