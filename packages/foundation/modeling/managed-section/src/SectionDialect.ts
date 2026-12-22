/**
 * The marker dialect for managed sections: how BEGIN/END markers are
 * rendered and scanned, line endings, and the render error.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CommentStyle } from "./CommentStyle.schema.ts"
import type { Section, SectionId } from "./Section.schema.ts"
import { SectionKey } from "./Section.schema.ts"
import { isValidAttributeName, isValidAttributeValue, parseAttributeRun } from "./internal/attributes.ts"
import { $I } from "./internal/identity.ts"

/**
 * The LF or CRLF line ending used by a document.
 *
 * **Example** (Accepted line endings)
 *
 * ```ts
 * import { Eol } from "@beep/managed-section/SectionDialect"
 *
 * void Eol.literals
 * ```
 *
 * @see {@link Eol.Encoded} for the LF and CRLF line endings
 * @category models
 */
// literal-case: LF and CRLF line-ending characters
export const Eol = LiteralKit(["\n", "\r\n"]).pipe(
  $I.annotate("Eol", { description: "The LF or CRLF line ending used by a document." })
)

export type Eol = typeof Eol.Type

export declare namespace Eol {
  /**
   * `Eol` as it is encoded.
   *
   * @see {@link Eol} for the schema that checks the LF and CRLF line endings
   * @category models
   */
  export type Encoded = "\n" | "\r\n"
}

/**
 * Raised when a section cannot be turned into marker-delimited text.
 *
 * **Details**
 *
 * These reasons describe a document this package would be unable to read back
 * correctly, so rendering refuses rather than writing something it cannot
 * re-parse.
 *
 * **Example** (Inspect a duplicate declaration refusal)
 *
 * ```ts
 * import { SectionRenderError } from "@beep/managed-section/SectionDialect"
 *
 * const error = SectionRenderError.make({ reason: "DuplicateDeclaration", key: "tool" })
 * void error.message
 * ```
 *
 * @see {@link SectionRenderError.Encoded} for fields such as `_tag` and `reason`
 * @category errors
 */
export class SectionRenderError extends S.TaggedError<SectionRenderError, { readonly brand: unique symbol }>(
  $I.id("SectionRenderError")
)(
  "SectionRenderError",
  {
    /**
     * Why rendering refused the section.
     */
    reason: S.Literals([
      "MarkerInContent",
      "UnknownCommentStyle",
      "DuplicateDeclaration",
      "InvalidAttribute",
      "TrailingCarriageReturn"
    ]).pipe(
      S.annotateKey({
        description:
          "`MarkerInContent` — content carries a line the scanner would read as a marker. `UnknownCommentStyle` — the section's comment style is not in the dialect's set. `DuplicateDeclaration` — the same identity was declared twice in one call. `InvalidAttribute` — an attribute's name or value cannot round-trip verbatim. `TrailingCarriageReturn` — LF rendering would absorb the final bare CR."
      })
    ),
    /**
     * The key of the section that could not be rendered.
     */
    key: S.String.pipe(S.annotateKey({ description: "The key of the section that could not be rendered." })),
    /**
     * The offending attribute's name, when the refusal names one.
     */
    attribute: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The offending attribute's name, when the refusal names one."
      })
    )
  },
  {
    description: "Raised when a section cannot be turned into marker-delimited text."
  }
) {
  /**
   * Guards whether an unknown value is a {@link SectionRenderError}.
   *
   * **Example** (Guard a render error)
   *
   * ```ts
   * import { SectionRenderError } from "@beep/managed-section/SectionDialect"
   *
   * const error = SectionRenderError.make({ reason: "DuplicateDeclaration", key: "tool" })
   * SectionRenderError.is(error) // => true
   * ```
   *
   * @category guards
   */
  static readonly is = S.is(SectionRenderError)

  /**
   * Explains why rendering refused the named section.
   *
   * **Example** (Name the invalid attribute)
   *
   * ```ts
   * import { SectionRenderError } from "@beep/managed-section/SectionDialect"
   *
   * const error = SectionRenderError.make({ reason: "InvalidAttribute", key: "tool", attribute: "origin" })
   * void error.message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return Match.value(this.reason).pipe(
      Match.when("MarkerInContent", () => `Section "${this.key}" has content containing a managed-section marker`),
      Match.when(
        "UnknownCommentStyle",
        () => `Section "${this.key}" uses a comment style this dialect does not recognize`
      ),
      Match.when("InvalidAttribute", () =>
        O.match(O.fromUndefinedOr(this.attribute), {
          onNone: () => `Section "${this.key}" declares an attribute with an invalid name or value`,
          onSome: (attribute) => `Section "${this.key}" declares attribute "${attribute}" with an invalid name or value`
        })
      ),
      Match.when(
        "TrailingCarriageReturn",
        () => `Section "${this.key}" ends in a bare carriage return that LF rendering cannot preserve`
      ),
      Match.when("DuplicateDeclaration", () => `Section "${this.key}" was declared twice in one call`),
      Match.exhaustive
    )
  }
}

export declare namespace SectionRenderError {
  /**
   * `SectionRenderError` as it is encoded.
   *
   * @see {@link SectionRenderError} for the schema that checks fields such as `_tag` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SectionRenderError"
    readonly reason:
      | "MarkerInContent"
      | "UnknownCommentStyle"
      | "DuplicateDeclaration"
      | "InvalidAttribute"
      | "TrailingCarriageReturn"
    readonly key: string
    readonly attribute?: string
  }
}

const KEY_CAPTURE_MIRRORING_SECTION_KEY = "([A-Za-z0-9][A-Za-z0-9._-]*)"

const escapeRegex = (value: string): string => Str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")(value)

const GAP = "[ \\t]+"

const LINE_START_OR_AFTER_DOCUMENT_LEADING_BOM = "(?:^|(?<=(?<![\\s\\S])\\uFEFF))"

const UNCONSUMED_LINE_END_LOOKAHEAD = "(?=[\\r\\n\\u2028\\u2029]|(?![\\s\\S]))"

const escapedWithSpaceRunsAsGap = (text: string): string => Str.replace(/ +/g, GAP)(escapeRegex(text))

type RuleSpan = readonly [ruleStart: number, runEnd: number]

type ClosingBoundary = readonly [end: number, ruleStart: number, runEnd: number]

type MarkerSpan = readonly [end: number, runEnd: number]

interface CompiledMatcher {
  readonly style: CommentStyle
  readonly regex: RegExp
}

const markerGapStart: {
  (text: string, end: number): number
  (end: number): (text: string) => number
} = dual(2, (text: string, end: number): number => {
  let index = end
  while (index > 0 && (text[index - 1] === " " || text[index - 1] === "\t")) index -= 1
  return index
})

const markerGapEnd = (options: { readonly text: string; readonly start: number; readonly limit: number }): number => {
  let index = options.start
  while (index < options.limit && (options.text[index] === " " || options.text[index] === "\t")) index += 1
  return index
}

const literalSuffixGap = (options: {
  readonly text: string
  readonly boundary: number
  readonly end: number
  readonly suffix: string
  readonly suffixEnd: number
}): O.Option<number> => {
  const suffixStart = options.end - options.suffixEnd
  const suffixStop = options.end + options.suffix.length - options.suffixEnd
  if (
    suffixStart < 0 ||
    suffixStop > options.boundary ||
    Str.slice(suffixStart, suffixStop)(options.text) !== options.suffix
  ) {
    return O.none()
  }
  const gapStart = markerGapStart(options.text, suffixStart)
  return gapStart === suffixStart ? O.none() : O.some(gapStart)
}

const ruleEndBeforeSuffix = (options: {
  readonly text: string
  readonly boundary: number
  readonly suffix: string
}): O.Option<number> => {
  const end = markerGapStart(options.text, options.boundary)
  const suffixEnd = markerGapStart(options.suffix, options.suffix.length)
  if (suffixEnd !== 0) {
    return literalSuffixGap({
      text: options.text,
      boundary: options.boundary,
      end,
      suffix: options.suffix,
      suffixEnd
    })
  }
  const whitespaceSuffixFollowsSeparateGap = Str.includes(options.suffix)(
    Str.slice(end + 1, options.boundary)(options.text)
  )
  return whitespaceSuffixFollowsSeparateGap ? O.some(end) : O.none()
}

const ruleSpan: {
  (text: string, end: number): O.Option<RuleSpan>
  (end: number): (text: string) => O.Option<RuleSpan>
} = dual(2, (text: string, end: number): O.Option<RuleSpan> => {
  if (end < 3 || Str.slice(end - 3, end)(text) !== "---") return O.none()
  const ruleStart = end - 3
  const runEnd = markerGapStart(text, ruleStart)
  return runEnd === ruleStart ? O.none() : O.some([ruleStart, runEnd])
})

const closingRule: {
  (text: string, boundary: number, style: CommentStyle): O.Option<RuleSpan>
  (boundary: number, style: CommentStyle): (text: string) => O.Option<RuleSpan>
} = dual(3, (text: string, boundary: number, style: CommentStyle): O.Option<RuleSpan> => {
  const end = O.match(O.fromUndefinedOr(style.suffix), {
    onNone: () => O.some(markerGapStart(text, boundary)),
    onSome: (suffix) => ruleEndBeforeSuffix({ text, boundary, suffix })
  })
  return O.flatMap(end, (offset) => ruleSpan(text, offset))
})

const multilineBoundariesAndCrLfBreaks = (text: string): readonly [ReadonlyArray<number>, ReadonlyArray<number>] => {
  const endings: Array<number> = []
  const breaks: Array<number> = []
  for (const match of Str.matchAll(/[\r\n\u2028\u2029]|$/g)(text)) {
    const offsetOption = O.fromUndefinedOr(match.index)
    if (O.isNone(offsetOption)) continue
    const offset = offsetOption.value
    endings.push(offset)
    if (text[offset] === "\r" || text[offset] === "\n") breaks.push(offset)
  }
  return [endings, breaks]
}

const closingBoundaries = (options: {
  readonly text: string
  readonly endings: ReadonlyArray<number>
  readonly style: CommentStyle
}): ReadonlyArray<ClosingBoundary> => {
  const boundaries: Array<ClosingBoundary> = []
  for (const end of options.endings) {
    const boundary = closingRule(options.text, end, options.style)
    if (O.isSome(boundary)) boundaries.push([end, boundary.value[0], boundary.value[1]])
  }
  return boundaries
}

const markerAttributes = (options: {
  readonly text: string
  readonly match: RegExpMatchArray
  readonly headEnd: number
  readonly runEnd: number
}): O.Option<Record<string, string>> => {
  const runStart = markerGapEnd({ text: options.text, start: options.headEnd, limit: options.runEnd })
  if (runStart >= options.runEnd) return O.some({})
  if (options.match[1] === "END") return O.none()
  const run = Str.slice(runStart, options.runEnd)(options.text)
  const parsed = parseAttributeRun(run)
  if (O.isNone(parsed)) return O.none()
  options.match[3] = run
  return parsed
}

const makeBoundaryCursor = (options: {
  readonly text: string
  readonly breaks: ReadonlyArray<number>
  readonly boundaries: ReadonlyArray<ClosingBoundary>
}) => {
  let boundary = 0
  let lineBreak = 0
  let consumedRegardlessOfAttributes = 0

  const advance = (headEnd: number): void => {
    while (lineBreak < options.breaks.length && A.getUnsafe(options.breaks, lineBreak) < headEnd) lineBreak += 1
    while (boundary < options.boundaries.length && A.getUnsafe(options.boundaries, boundary)[1] <= headEnd)
      boundary += 1
  }

  return (input: { readonly start: number; readonly headEnd: number }): MarkerSpan | "Skip" | "Exhausted" => {
    if (input.start < consumedRegardlessOfAttributes) return "Skip"
    advance(input.headEnd)
    if (boundary === options.boundaries.length) return "Exhausted"
    const [end, ruleStart, runEnd] = A.getUnsafe(options.boundaries, boundary)
    const lineEnd = lineBreak < options.breaks.length ? A.getUnsafe(options.breaks, lineBreak) : options.text.length
    if (end > lineEnd || ruleStart <= input.headEnd) return "Skip"
    consumedRegardlessOfAttributes = end
    return [end, runEnd]
  }
}

function* styleMatches(options: {
  readonly text: string
  readonly matcher: CompiledMatcher
  readonly breaks: ReadonlyArray<number>
  readonly endings: ReadonlyArray<number>
}): Generator<readonly [CommentStyle, RegExpMatchArray, Record<string, string>]> {
  const locateBoundary = makeBoundaryCursor({
    text: options.text,
    breaks: options.breaks,
    boundaries: closingBoundaries({ text: options.text, endings: options.endings, style: options.matcher.style })
  })
  for (const match of Str.matchAll(options.matcher.regex)(options.text)) {
    const startOption = O.fromUndefinedOr(match.index)
    if (O.isNone(startOption)) continue
    const start = startOption.value
    const headEnd = start + match[0].length
    const span = locateBoundary({ start, headEnd })
    if (span === "Exhausted") break
    if (span === "Skip") continue
    const attributes = markerAttributes({ text: options.text, match, headEnd, runEnd: span[1] })
    if (O.isNone(attributes)) continue
    match[0] = Str.slice(start, span[0])(options.text)
    yield [options.matcher.style, match, attributes.value] as const
  }
}

const invalidAttribute = (attributes: R.ReadonlyRecord<string, string>): O.Option<string> =>
  O.map(
    A.findFirst(
      R.toEntries(attributes),
      ([name, value]) => !isValidAttributeName(name) || !isValidAttributeValue(value)
    ),
    ([name]) => name
  )

/**
 * The text of one literal marker, between the comment prefix and suffix.
 *
 * **Details**
 *
 * Single-line, free of control characters, with no leading or trailing
 * whitespace (both would be lost on a read), and never starting with the
 * `---` rule, so a literal marker can never be read as a ruled one.
 */
const MarkerText = S.String.check(
  S.isPattern(
    /^[^\s\u0000-\u001f\u007f-\u009f](?:[^\u0000-\u001f\u007f-\u009f\u2028\u2029]*[^\s\u0000-\u001f\u007f-\u009f])?$/u,
    {
      description: "A literal marker text is one trimmed line without control characters.",
      message: "Expected a trimmed single-line marker text without control characters."
    }
  ),
  S.makeFilter((text: string) => !Str.startsWith("---")(text), {
    description: "A literal marker text does not start with the `---` rule of the ruled form.",
    message: "Expected a marker text that does not start with '---'."
  })
).pipe($I.annotate("MarkerText", { description: "The text of one literal marker inside its comment." }))

const collapseSpaceRunsLikeScanner = (text: string): string => Str.replace(/ +/g, " ")(text)

/**
 * A fixed BEGIN/END marker spelling for one section key.
 *
 * **Details**
 *
 * Some documents carry markers written before this package existed, such as
 * `<!-- BEGIN GENERATED: INSTRUMENTATION CATALOG -->`. Listing them on a
 * {@link LiteralMarkerDialect} lets those sections be read and rewritten byte for byte without a
 * one-time marker migration. `begin` and `end` are the text between the
 * comment prefix and suffix, compared with the same whitespace tolerance as
 * the ruled form. A literal marker carries no attributes.
 *
 * **Example** (Spell a legacy section's markers)
 *
 * ```ts
 * import { SectionMarkers } from "@beep/managed-section/SectionDialect"
 *
 * const markers = SectionMarkers.make({
 *   key: "status",
 *   begin: "BEGIN GENERATED: STATUS",
 *   end: "END GENERATED: STATUS"
 * })
 * void markers.begin
 * ```
 *
 * @see {@link SectionMarkers.Encoded} for fields such as `key` and `begin`
 * @category models
 */
export class SectionMarkers extends S.Opaque<SectionMarkers, { readonly brand: unique symbol }>()(
  S.Struct({
    key: SectionKey.pipe(S.annotateKey({ description: "The section key these markers spell." })),
    begin: MarkerText.pipe(S.annotateKey({ description: "The opening marker text inside its comment." })),
    end: MarkerText.pipe(S.annotateKey({ description: "The closing marker text inside its comment." }))
  })
    .check(
      S.makeFilter(
        (markers) => collapseSpaceRunsLikeScanner(markers.begin) !== collapseSpaceRunsLikeScanner(markers.end),
        {
          description: "The opening and closing marker texts differ, also once space runs are collapsed.",
          message: "Expected the begin and end marker texts to differ."
        }
      )
    )
    .pipe(
      $I.annotate("SectionMarkers", {
        description: "A fixed BEGIN/END marker spelling for one section key."
      })
    )
) {}

export declare namespace SectionMarkers {
  /**
   * `SectionMarkers` as it is encoded.
   *
   * @see {@link SectionMarkers} for the schema that checks fields such as `key` and `begin`
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly begin: string
    readonly end: string
  }
}

const DistinctSpellings = S.makeFilter(
  (markers: ReadonlyArray<SectionMarkers>) =>
    A.length(A.dedupe(A.map(markers, (entry) => entry.key))) === A.length(markers) &&
    A.length(
      A.dedupe(
        A.flatMap(markers, (entry) => [
          collapseSpaceRunsLikeScanner(entry.begin),
          collapseSpaceRunsLikeScanner(entry.end)
        ])
      )
    ) ===
      2 * A.length(markers),
  {
    description:
      "Each key has at most one literal spelling, and every literal marker text is distinct once space runs are collapsed.",
    message: "Expected distinct keys and distinct marker texts across the literal spellings."
  }
)

const literalPattern = (text: string): string => `(${escapedWithSpaceRunsAsGap(text)})`

function* literalMatches(options: {
  readonly text: string
  readonly matcher: CompiledMatcher
  readonly markers: ReadonlyArray<SectionMarkers>
}): Generator<readonly [CommentStyle, RegExpMatchArray, Record<string, string>]> {
  for (const match of Str.matchAll(options.matcher.regex)(options.text)) {
    const matchedGroup = A.findFirstIndex(A.drop(match, 1), P.isString)
    if (O.isNone(matchedGroup)) continue
    const onlyMatchedGroup = matchedGroup.value
    const spellingOfGroupPair = A.getUnsafe(options.markers, onlyMatchedGroup >> 1)
    const isBeginOfPair = onlyMatchedGroup % 2 === 0
    match[1] = isBeginOfPair ? "BEGIN" : "END"
    match[2] = spellingOfGroupPair.key
    yield [options.matcher.style, match, {}] as const
  }
}

const spellingFor: {
  (spellings: ReadonlyArray<SectionMarkers>, key: string): O.Option<SectionMarkers>
  (key: string): (spellings: ReadonlyArray<SectionMarkers>) => O.Option<SectionMarkers>
} = dual(2, (spellings: ReadonlyArray<SectionMarkers>, key: string): O.Option<SectionMarkers> =>
  A.findFirst(spellings, (entry) => entry.key === key)
)

const compileLiteralMatchers = (options: {
  readonly styles: ReadonlyArray<CommentStyle>
  readonly markers: ReadonlyArray<SectionMarkers>
}): ReadonlyArray<CompiledMatcher> => {
  const texts = A.join(
    A.flatMap(options.markers, (entry) => [literalPattern(entry.begin), literalPattern(entry.end)]),
    "|"
  )
  return A.map(options.styles, (style) => {
    const suffix = O.match(O.fromUndefinedOr(style.suffix), {
      onNone: () => "",
      onSome: (value) => `${GAP}${escapeRegex(value)}`
    })
    return {
      style,
      regex: new RegExp(
        `${LINE_START_OR_AFTER_DOCUMENT_LEADING_BOM}${escapeRegex(style.prefix)}${GAP}(?:${texts})${suffix}[ \\t]*${UNCONSUMED_LINE_END_LOOKAHEAD}`,
        "gm"
      )
    }
  })
}

/**
 * The marker vocabulary: what phrase delimits a managed section, and which comment styles a document is scanned for.
 *
 * **Details**
 *
 * `styles` exists because reconciliation must **recognize sections it does
 * not own** — a foreign tool's block in the same file is preserved verbatim
 * and must never be mistaken for prose. That set cannot be derived from the
 * caller's own sections, because a foreign block's style may appear nowhere
 * in them.
 *
 * One phrase per dialect is deliberate: two ruled marker families in one
 * document make parsing ambiguous for no benefit anyone has asked for.
 *
 * A document whose markers predate this package is read with a
 * {@link LiteralMarkerDialect}, which adds fixed spellings for individual keys.
 *
 * **Example** (Choose a custom marker phrase)
 *
 * ```ts
 * import { CommentStyle } from "@beep/managed-section/CommentStyle"
 * import { SectionDialect } from "@beep/managed-section/SectionDialect"
 *
 * const dialect = SectionDialect.make({ phrase: "GENERATED CODE", styles: [CommentStyle.slash] })
 * void dialect.phrase
 * void dialect.recognizes(CommentStyle.slash)
 * ```
 *
 * @see {@link SectionDialect.Encoded} for the `phrase` and `styles` fields
 * @category models
 */
export class SectionDialect extends S.Class<SectionDialect, { readonly brand: unique symbol }>($I.id("SectionDialect"))(
  {
    /**
     * The phrase between the key and the closing rule.
     *
     * **Details**
     *
     * Letters, digits, spaces and underscores only. Dashes are excluded so a
     * phrase can never contain the `---` rule and make a marker ambiguous
     * against itself.
     */
    phrase: S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9 _]*$/u)).pipe(
      S.annotateKey({ description: "The phrase between the key and the closing rule." })
    ),
    /**
     * Which comment styles the document scanner recognizes. At least one.
     */
    styles: S.Array(CommentStyle)
      .check(S.isMinLength(1))
      .pipe(
        S.annotateKey({
          description: "Which comment styles the document scanner recognizes. At least one."
        })
      )
  },
  {
    description:
      "The marker vocabulary: what phrase delimits a managed section, and which comment styles a document is scanned for."
  }
) {
  readonly #compiledMatchers = this.compileMatchers()

  /**
   * The zero-configuration dialect: the phrase `MANAGED SECTION` and every
   * preset comment style.
   *
   * **Example** (Inspect the default marker vocabulary)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * void SectionDialect.default.phrase
   * void SectionDialect.default.styles
   * ```
   *
   * @category constants
   */
  static readonly default: SectionDialect = SectionDialect.make({
    phrase: "MANAGED SECTION",
    styles: CommentStyle.presets
  })

  /**
   * True when a section written in this style can be scanned back.
   *
   * **Example** (Check a custom style against the dialect)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * void SectionDialect.default.recognizes(CommentStyle.hash)
   * void SectionDialect.default.recognizes(CommentStyle.make({ prefix: "%" }))
   * ```
   *
   * @category predicates
   */
  recognizes(style: CommentStyle): boolean {
    return A.some(this.styles, (candidate) => Eq.equals(candidate, style))
  }

  /**
   * The opening marker line for an identity, without a line break.
   *
   * **Example** (Format a hash BEGIN marker)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * const id = SectionId.make({ key: "tool", commentStyle: CommentStyle.hash })
   * void SectionDialect.default.beginMarker(id)
   * ```
   *
   * @category formatting
   */
  beginMarker(id: SectionId): string {
    return this.marker({ edge: "BEGIN", id })
  }

  /**
   * The closing marker line for an identity, without a line break.
   *
   * **Example** (Format a hash END marker)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * const id = SectionId.make({ key: "tool", commentStyle: CommentStyle.hash })
   * void SectionDialect.default.endMarker(id)
   * ```
   *
   * @category formatting
   */
  endMarker(id: SectionId): string {
    return this.marker({ edge: "END", id })
  }

  /**
   * A section as marker-delimited text, or a typed refusal.
   *
   * **Details**
   *
   * Fails rather than producing a document it could not read back: see
   * {@link SectionRenderError}. Content is emitted with `eol` throughout,
   * so a section rendered into a CRLF document stays CRLF.
   *
   * **Example** (Render content with CRLF line endings)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * const id = SectionId.make({ key: "tool", commentStyle: CommentStyle.hash })
   * const rendered = SectionDialect.default.render(id.section("first\nsecond"), "\r\n")
   * void Result.isSuccess(rendered)
   * ```
   *
   * @category formatting
   */
  render(...args: readonly [section: Section, eol?: Eol]): Result.Result<string, SectionRenderError> {
    const [section, eol] = args
    const preflight = this.validateForRender(section)
    if (O.isSome(preflight)) {
      return Result.fail(preflight.value)
    }
    const normalized = Str.replace(/\r\n/g, "\n")(section.content)
    const formatWithEol = (lineEnding: Eol): Result.Result<string, SectionRenderError> => {
      if (lineEnding === "\n" && Str.endsWith("\r")(normalized)) {
        return Result.fail(SectionRenderError.make({ reason: "TrailingCarriageReturn", key: section.key }))
      }
      const body = lineEnding === "\n" ? normalized : Str.replace(/\n/g, lineEnding)(normalized)
      const begin = this.marker({ edge: "BEGIN", id: section.id, attributes: section.attributes })
      if (!this.readsBack({ begin, section })) {
        return Result.fail(SectionRenderError.make({ reason: "InvalidAttribute", key: section.key }))
      }
      return Result.succeed(`${begin}${lineEnding}${body}${lineEnding}${this.endMarker(section.id)}`)
    }
    return O.match(O.fromUndefinedOr(eol), {
      onNone: () => formatWithEol("\n"),
      onSome: formatWithEol
    })
  }

  /**
   * True when `text` contains a line this dialect would read as a marker.
   *
   * **Example** (Detect markers inside proposed content)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * void SectionDialect.default.containsMarker("# --- BEGIN tool MANAGED SECTION ---")
   * void SectionDialect.default.containsMarker("echo hello")
   * ```
   *
   * @category predicates
   */
  containsMarker(text: string): boolean {
    const contentAfterOpeningMarkerLine = `\n${text}`
    for (const _marker of this.markerMatches(contentAfterOpeningMarkerLine)) return true
    return false
  }

  /**
   * Yields recognized markers with their captures, source spans and attributes.
   *
   * **Details**
   *
   * Closing boundaries are recognized once per multiline boundary and style.
   * A forward cursor associates each candidate prefix with the first closing
   * boundary before CR or LF, then parses its single extracted attribute run.
   * Unicode multiline boundaries may end a marker or occur inside a quoted
   * value, preserving the regex grammar without repeated tail backtracking.
   *
   * **Example** (Read marker captures and source offsets)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * for (const [style, match, attributes] of SectionDialect.default.markerMatches("# --- BEGIN tool MANAGED SECTION ---")) {
   *   void [style.prefix, match[1], match[2], match.index, attributes]
   * }
   * ```
   *
   * @category getters
   */
  *markerMatches(text: string): Iterable<readonly [CommentStyle, RegExpMatchArray, Record<string, string>]> {
    const [endings, breaks] = multilineBoundariesAndCrLfBreaks(text)
    for (const matcher of this.matchers()) {
      for (const hit of styleMatches({ text, matcher, breaks, endings })) {
        if (O.isNone(spellingFor(this.spellings(), A.getUnsafe(hit[1], 2)))) yield hit
      }
    }
    for (const matcher of this.literalMatchers()) yield* literalMatches({ text, matcher, markers: this.spellings() })
  }

  /**
   * The fixed marker spellings this dialect renders and scans, by key.
   *
   * **Details**
   *
   * Empty for a ruled dialect; a {@link LiteralMarkerDialect} returns its
   * `markers`. A key with a literal spelling has no ruled one.
   *
   * **Example** (Inspect the literal spellings)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * void SectionDialect.default.spellings()
   * ```
   *
   * @category getters
   */
  spellings(): ReadonlyArray<SectionMarkers> {
    return []
  }

  /**
   * The compiled literal-marker scanners, one per recognized comment style.
   *
   * **Details**
   *
   * Empty for a ruled dialect. A literal marker starts its line (after an
   * optional leading BOM), and only horizontal whitespace may follow it
   * before the line ending.
   *
   * **Example** (A ruled dialect has no literal scanners)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * void SectionDialect.default.literalMatchers()
   * ```
   *
   * @category getters
   */
  literalMatchers(): ReadonlyArray<CompiledMatcher> {
    return []
  }

  /**
   * One compiled scanner per recognized comment style, memoized.
   *
   * **Details**
   *
   * Each candidate pattern is anchored per line and bounds the key with an
   * explicit character class. {@link markerMatches} recognizes the closing
   * boundaries in linear time before parsing the attribute run. Prefix and phrase
   * fragments are regex-escaped; suffixes are compared literally.
   *
   * **Example** (Inspect the memoized scanner set)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * const dialect = SectionDialect.default
   * void dialect.matchers()
   * ```
   *
   * @category getters
   */
  matchers(): ReadonlyArray<CompiledMatcher> {
    const compile = () => this.compileMatchers()
    return #compiledMatchers in this ? this.#compiledMatchers : compile()
  }

  private validateForRender(section: Section): O.Option<SectionRenderError> {
    if (!this.recognizes(section.commentStyle)) {
      return O.some(SectionRenderError.make({ reason: "UnknownCommentStyle", key: section.key }))
    }
    const invalid = invalidAttribute(section.attributes)
    if (O.isSome(invalid)) {
      return O.some(SectionRenderError.make({ reason: "InvalidAttribute", key: section.key, attribute: invalid.value }))
    }
    if (this.containsMarker(section.content)) {
      return O.some(SectionRenderError.make({ reason: "MarkerInContent", key: section.key }))
    }
    return O.none()
  }

  private compileMatchers(): ReadonlyArray<CompiledMatcher> {
    const phrase = escapedWithSpaceRunsAsGap(this.phrase)
    return A.map(this.styles, (style) => ({
      style,
      regex: new RegExp(
        `${LINE_START_OR_AFTER_DOCUMENT_LEADING_BOM}${escapeRegex(style.prefix)}${GAP}---${GAP}(BEGIN|END)${GAP}${KEY_CAPTURE_MIRRORING_SECTION_KEY}${GAP}${phrase}(?=[ \\t])`,
        "gm"
      )
    }))
  }

  private readsBack(options: { readonly begin: string; readonly section: Section }): boolean {
    return A.some(
      A.fromIterable(this.markerMatches(options.begin)),
      ([style, match, attributes]) =>
        match.index === 0 &&
        match[0] === options.begin &&
        match[1] === "BEGIN" &&
        match[2] === options.section.key &&
        Eq.equals(style, options.section.commentStyle) &&
        Eq.equals(attributes, options.section.attributes)
    )
  }

  /**
   * Guards whether an unknown value is a {@link SectionDialect}.
   *
   * **Example** (Guard a dialect)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * SectionDialect.is(SectionDialect.default) // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(SectionDialect)

  /**
   * Encodes a {@link SectionDialect} into its wire shape in `Effect`.
   *
   * **Example** (Encode the default dialect)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   *
   * void SectionDialect.encodeEffect(SectionDialect.default)
   * ```
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(SectionDialect)

  private marker(options: {
    readonly edge: "BEGIN" | "END"
    readonly id: SectionId
    readonly attributes?: R.ReadonlyRecord<string, string>
  }): string {
    const literal = spellingFor(this.spellings(), options.id.key)
    if (O.isSome(literal)) {
      return options.id.commentStyle.comment(options.edge === "BEGIN" ? literal.value.begin : literal.value.end)
    }
    const run = O.match(O.fromUndefinedOr(options.attributes), {
      onNone: () => "",
      onSome: (attributes) =>
        A.join(
          R.collect(attributes, (name, value) => ` ${name}="${value}"`),
          ""
        )
    })
    return options.id.commentStyle.comment(`--- ${options.edge} ${options.id.key} ${this.phrase}${run} ---`)
  }
}

export declare namespace SectionDialect {
  /**
   * `SectionDialect` as it is encoded.
   *
   * @see {@link SectionDialect} for the schema that checks the `phrase` and `styles` fields
   * @category models
   */
  export interface Encoded {
    readonly phrase: string
    readonly styles: ReadonlyArray<CommentStyle.Encoded>
  }
}

/**
 * A dialect that adds fixed marker spellings for individual keys.
 *
 * **Details**
 *
 * Every key listed in `markers` is rendered and scanned with its literal
 * {@link SectionMarkers} instead of the ruled
 * `--- BEGIN <key> <phrase> ---` form; every other key keeps the ruled form.
 * A listed key has exactly one spelling, so a ruled marker naming it is
 * ordinary text to this dialect. Everything else, the scanner's refusals,
 * line-ending handling and read-back check included, comes from {@link SectionDialect}.
 * `markers` is non-empty, holds one spelling per key and never reuses a
 * marker text.
 *
 * **Example** (Read and rewrite a legacy generated section)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { CommentStyle } from "@beep/managed-section/CommentStyle"
 * import { SectionId } from "@beep/managed-section/Section"
 * import { LiteralMarkerDialect, SectionMarkers } from "@beep/managed-section/SectionDialect"
 * import { SectionDocument } from "@beep/managed-section/SectionDocument"
 *
 * const dialect = LiteralMarkerDialect.make({
 *   phrase: "MANAGED SECTION",
 *   styles: [CommentStyle.html],
 *   markers: [SectionMarkers.make({ key: "status", begin: "BEGIN STATUS", end: "END STATUS" })]
 * })
 * const id = SectionId.make({ key: "status", commentStyle: CommentStyle.html })
 * const parsed = SectionDocument.parseResult("<!-- BEGIN STATUS -->\nold\n<!-- END STATUS -->\n", dialect)
 * const next = Result.flatMap(parsed, (document) => document.reconcile([id.section("new")]))
 * void Result.isSuccess(next)
 * ```
 *
 * @see {@link LiteralMarkerDialect.Encoded} for fields such as `phrase` and `styles`
 * @category models
 */
export class LiteralMarkerDialect extends SectionDialect.extend<LiteralMarkerDialect>($I.id("LiteralMarkerDialect"))(
  {
    /**
     * The fixed spellings, one per key. Non-empty.
     */
    markers: S.NonEmptyArray(SectionMarkers)
      .check(DistinctSpellings)
      .pipe(
        S.annotateKey({
          description: "The fixed BEGIN/END spellings, one per key, rendered and scanned instead of the ruled form."
        })
      )
  },
  {
    description: "A dialect that adds fixed marker spellings for individual keys."
  }
) {
  readonly #compiledLiteralMatchers = compileLiteralMatchers({ styles: this.styles, markers: this.markers })

  /**
   * The listed spellings.
   *
   * **Example** (Read the spellings back)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { LiteralMarkerDialect, SectionMarkers } from "@beep/managed-section/SectionDialect"
   *
   * const dialect = LiteralMarkerDialect.make({
   *   phrase: "MANAGED SECTION",
   *   styles: [CommentStyle.html],
   *   markers: [SectionMarkers.make({ key: "status", begin: "BEGIN STATUS", end: "END STATUS" })]
   * })
   * void dialect.spellings()
   * ```
   *
   * @category getters
   */
  override spellings(): ReadonlyArray<SectionMarkers> {
    return this.markers
  }

  /**
   * One compiled literal-marker scanner per recognized comment style, memoized.
   *
   * **Example** (Count the literal scanners)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { LiteralMarkerDialect, SectionMarkers } from "@beep/managed-section/SectionDialect"
   *
   * const dialect = LiteralMarkerDialect.make({
   *   phrase: "MANAGED SECTION",
   *   styles: [CommentStyle.html, CommentStyle.hash],
   *   markers: [SectionMarkers.make({ key: "status", begin: "BEGIN STATUS", end: "END STATUS" })]
   * })
   * void dialect.literalMatchers()
   * ```
   *
   * @category getters
   */
  override literalMatchers(): ReadonlyArray<CompiledMatcher> {
    const compile = () => compileLiteralMatchers({ styles: this.styles, markers: this.markers })
    return #compiledLiteralMatchers in this ? this.#compiledLiteralMatchers : compile()
  }
}

export declare namespace LiteralMarkerDialect {
  /**
   * `LiteralMarkerDialect` as it is encoded.
   *
   * @see {@link LiteralMarkerDialect} for the schema that checks fields such as `phrase` and `styles`
   * @category models
   */
  export interface Encoded {
    readonly phrase: string
    readonly styles: ReadonlyArray<CommentStyle.Encoded>
    readonly markers: readonly [SectionMarkers.Encoded, ...ReadonlyArray<SectionMarkers.Encoded>]
  }
}
