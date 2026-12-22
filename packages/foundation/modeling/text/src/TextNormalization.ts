/**
 * Text normalizations that record where each part of the normalized text came
 * from.
 *
 * **Details**
 *
 * `normalizeText` returns the normalized text and the gap-free list of aligned
 * segments between the two: a `Kept` segment is text left unchanged and a
 * `Rewritten` segment is a part the normalization rewrote as a whole. Every
 * position is `Utf16CodeUnit`. The segments are what a recorded normalization
 * hands to re-anchoring, so a range cut inside a rewritten part widens to its
 * edges instead of landing in the middle of a rewrite.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { AlignedSegment } from "./LocatorMap.schema.ts"
import { Position } from "./OffsetUnit.ts"
import { $I } from "./internal/identity.ts"

/**
 * A text normalization that records its aligned segments: Nfkc or Dehyphenate.
 *
 * **Details**
 *
 * The normalizations a text can go through: Unicode NFKC, and the removal of
 * a hyphen and line break inside a word.
 *
 * Type for {@link TextNormalization}.
 *
 * **Example** (Check a normalization)
 *
 * ```ts
 * import { TextNormalization } from "@beep/text/TextNormalization"
 *
 * TextNormalization.is.Dehyphenate("Dehyphenate") // => true
 * ```
 *
 * **Example** (Annotate a normalization)
 *
 * ```ts
 * import type { TextNormalization } from "@beep/text/TextNormalization"
 *
 * const normalization: TextNormalization = "Nfkc"
 * normalization // => "Nfkc"
 * ```
 *
 * @see {@link TextNormalization.Encoded} for the input alternatives `"Nfkc"` and `"Dehyphenate"`
 * @category models
 */
export const TextNormalization = LiteralKit(["Nfkc", "Dehyphenate"]).pipe(
  $I.annotate("TextNormalization", {
    description: "A text normalization that records its aligned segments: Nfkc or Dehyphenate."
  })
)

export type TextNormalization = typeof TextNormalization.Type

export declare namespace TextNormalization {
  /**
   * Encoded representation of {@link TextNormalization}.
   *
   * @see {@link TextNormalization} for the schema that distinguishes the cases `"Nfkc"` and `"Dehyphenate"`
   * @category models
   */
  export type Encoded = "Nfkc" | "Dehyphenate"
}

/**
 * A normalized text with the aligned segments that lead to it from its input.
 *
 * **Details**
 *
 * A normalized text and its aligned segments from the input: ordered,
 * disjoint, and covering both texts without a gap.
 *
 * **Example** (Read the segments of a ligature)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { normalizeText } from "@beep/text/TextNormalization"
 *
 * const normalized = normalizeText("ﬁne", "Nfkc")
 * normalized.text // => "fine"
 * A.map(normalized.segments, (segment) => segment._tag) // => ["Rewritten", "Kept"]
 * ```
 *
 * @see {@link NormalizedText.Encoded} for the `text` and `segments` fields
 * @category models
 */
export class NormalizedText extends S.Opaque<NormalizedText, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({ description: "The normalized text." }),
    segments: S.Array(AlignedSegment).annotateKey({
      description: "The aligned segments from the input to the normalized text, in order and without a gap."
    })
  }).pipe(
    $I.annotate("NormalizedText", {
      description: "A normalized text with the aligned segments that lead to it from its input."
    })
  )
) {}

export declare namespace NormalizedText {
  /**
   * Encoded representation of {@link NormalizedText}.
   *
   * @see {@link NormalizedText} for the schema that checks the `text` and `segments` fields
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly segments: ReadonlyArray<AlignedSegment.Encoded>
  }
}

const normalizeNfkc = Str.normalize("NFKC")

const startsWithMark = /^\p{M}/u

const hyphenBreak = /(?<=\p{L})[-‐](?:\r\n|\n|\r)(?=\p{Ll})/gu

type Rewrite = { readonly start: number; readonly end: number; readonly replacement: string }

const utf16: {
  (end: number): (start: number) => Position
  (start: number, end: number): Position
} = dual(2, (start: number, end: number): Position => Position.make({ unit: "Utf16CodeUnit", start, end }))

type ReadClusterForm = (cluster: string) => string

const joinedFormOrNewCluster: {
  (form: ReadClusterForm, scalar: string, scalarForm: string): (cluster: string) => O.Option<ReadClusterForm>
  (cluster: string, form: ReadClusterForm, scalar: string, scalarForm: string): O.Option<ReadClusterForm>
} = dual(4, (cluster: string, form: ReadClusterForm, scalar: string, scalarForm: string): O.Option<ReadClusterForm> => {
  if (Str.isEmpty(cluster)) {
    return O.none()
  }
  if (startsWithMark.test(scalarForm)) {
    return O.some(normalizeNfkc)
  }
  const joined = normalizeNfkc(cluster + scalar)
  return joined === form(cluster) + scalarForm ? O.none() : O.some(() => joined)
})

// decision: native-scan-hot-paths
const nfkcRewrites = (text: string): ReadonlyArray<Rewrite> => {
  const rewrites: Array<Rewrite> = []
  let start = 0
  let end = 0
  let cluster = ""
  let form: ReadClusterForm = normalizeNfkc
  const close = (): void => {
    const replacement = form(cluster)
    if (replacement !== cluster) {
      rewrites.push({ start, end, replacement })
    }
  }
  for (const scalar of text) {
    const scalarForm = normalizeNfkc(scalar)
    const joined = joinedFormOrNewCluster(cluster, form, scalar, scalarForm)
    if (O.isSome(joined)) {
      cluster += scalar
      form = joined.value
    } else {
      close()
      cluster = scalar
      start = end
      form = () => scalarForm
    }
    end += scalar.length
  }
  close()
  return rewrites
}

const isAstral = (codePoint: number): boolean => codePoint > 0xffff

const utf16WidthOfScalarEndingAt: {
  (offset: number): (text: string) => number
  (text: string, offset: number): number
} = dual(2, (text: string, offset: number): number => (O.exists(Str.codePointAt(text, offset - 2), isAstral) ? 2 : 1))
const utf16WidthOfScalarStartingAt: {
  (offset: number): (text: string) => number
  (text: string, offset: number): number
} = dual(2, (text: string, offset: number): number => (O.exists(Str.codePointAt(text, offset), isAstral) ? 2 : 1))

// decision: native-scan-hot-paths
const dehyphenateRewrites = (text: string): ReadonlyArray<Rewrite> => {
  const rewrites: Array<Rewrite> = []
  const pattern = new RegExp(hyphenBreak)
  const nextMatch = () => O.fromNullishOr(pattern.exec(text))
  for (let current = nextMatch(); O.isSome(current); current = nextMatch()) {
    const match = current.value
    const runStart = match.index
    const runEnd = runStart + match[0].length
    const start = runStart - utf16WidthOfScalarEndingAt(text, runStart)
    const end = runEnd + utf16WidthOfScalarStartingAt(text, runEnd)
    const after = Str.slice(runEnd, end)(text)
    const previous = A.last(rewrites)
    if (O.isSome(previous) && start < previous.value.end) {
      rewrites[rewrites.length - 1] = {
        start: previous.value.start,
        end,
        replacement: previous.value.replacement + after
      }
    } else {
      rewrites.push({ start, end, replacement: Str.slice(start, runStart)(text) + after })
    }
  }
  return rewrites
}

// decision: native-scan-hot-paths
const fromRewrites: {
  (rewrites: ReadonlyArray<Rewrite>): (text: string) => NormalizedText
  (text: string, rewrites: ReadonlyArray<Rewrite>): NormalizedText
} = dual(2, (text: string, rewrites: ReadonlyArray<Rewrite>): NormalizedText => {
  const parts: Array<string> = []
  const segments: Array<AlignedSegment> = []
  let at = 0
  let out = 0
  const keepUntil = (end: number): void => {
    if (end > at) {
      segments.push(AlignedSegment.cases.Kept.make({ from: utf16(at, end), to: utf16(out, out + end - at) }))
      parts.push(Str.slice(at, end)(text))
      out += end - at
    }
  }
  for (const { start, end, replacement } of rewrites) {
    keepUntil(start)
    const to = out + replacement.length
    segments.push(AlignedSegment.cases.Rewritten.make({ from: utf16(start, end), to: utf16(out, to) }))
    parts.push(replacement)
    out = to
    at = end
  }
  keepUntil(text.length)
  return NormalizedText.make({ text: A.join(parts, ""), segments })
})

/**
 * Normalize a text and record its aligned segments.
 *
 * **Details**
 *
 * - `Nfkc`: Unicode NFKC over clusters. A scalar joins the open cluster when
 *   its own NFKC form starts with a combining mark or when normalizing the two
 *   together differs from normalizing each; a cluster NFKC leaves unchanged is
 *   kept, any other is one rewritten segment. The text is
 *   `text.normalize("NFKC")`.
 * - `Dehyphenate`: removes `-` or U+2010 and one line break (`\r\n`, `\n` or
 *   `\r`) when a letter precedes and a lowercase letter follows. The letter
 *   before, the removed run and the letter after are one rewritten segment
 *   (`m-\np` to `mp`), and matches that share a letter merge into one
 *   (`a-\nb-\nc` to `abc`).
 *
 * **Example** (Join a word broken across lines)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { normalizeText } from "@beep/text/TextNormalization"
 *
 * const normalized = normalizeText("exam-\nple", "Dehyphenate")
 * normalized.text // => "example"
 * const segments = A.map(normalized.segments, (segment) => [segment._tag, segment.from.start, segment.from.end])
 * segments // => [["Kept", 0, 3], ["Rewritten", 3, 7], ["Kept", 7, 9]]
 * ```
 *
 * @category converting
 */
export const normalizeText: {
  /**
   * Data-last: choose the normalization first.
   *
   * **Example** (Choose the normalization first)
   *
   * ```ts
   * import { normalizeText } from "@beep/text/TextNormalization"
   *
   * const apply = normalizeText("Nfkc")
   * apply("①").text // => "1"
   * ```
   */
  (normalization: TextNormalization): (text: string) => NormalizedText
  /**
   * Data-first: supply the passage and normalization together.
   *
   * **Example** (Supply the passage and normalization together)
   *
   * ```ts
   * import { normalizeText } from "@beep/text/TextNormalization"
   *
   * normalizeText("①", "Nfkc").text // => "1"
   * ```
   */
  (text: string, normalization: TextNormalization): NormalizedText
} = dual(2, (text: string, normalization: TextNormalization): NormalizedText =>
  fromRewrites(
    text,
    TextNormalization.match(normalization, {
      Nfkc: () => nfkcRewrites(text),
      Dehyphenate: () => dehyphenateRewrites(text)
    })
  )
)
