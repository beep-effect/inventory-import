/**
 * The frontmatter capture — an offset-0 pre-scan, deliberately NOT a
 * registry construct.
 *
 * **Details**
 *
 * A registry entry would give this construct powers it must never have:
 * block starts can fire on any line, and frontmatter exists only as the very
 * first thing in a document. The scan runs once, before the line loop, and
 * on success the block pass simply starts after the closing fence. The
 * captured text is raw — it never enters the inline pass, and the engine
 * never decodes it (the codec modules do, over the public node).
 *
 * Grammar and its authorities (the fence set is deliberately closed):
 * - `---` opens yaml, closed by `---` — gray-matter@4.0.3's default
 * delimiters and default language, and remark-frontmatter's yaml preset.
 * - `+++` opens toml, closed by `+++` — remark-frontmatter's toml preset
 * (the markdown-ecosystem standard; mdast-util-frontmatter names the
 * `toml` node the same way).
 * - `---json` opens json, closed by `---` — gray-matter's language-hint
 * form (`---<language>` after the opening delimiter) with its built-in
 * JSON engine; the closing fence is the plain delimiter, as gray-matter
 * closes it.
 * - No other language hint is recognized (`---yaml`, `---toml`, `---coffee`
 * are content, not fences) — gray-matter parity is capability parity at
 * the `Frontmatter.schema` seam, not convention-for-convention emulation.
 * - A fence line is the fence followed by optional trailing spaces and tabs,
 * on the opening and the closing line alike. That is
 * micromark-extension-frontmatter@2.0.0's posture (its `openSequence` and
 * `closeSequence` states consume `markdownSpace` before the line ending),
 * so remark-frontmatter agrees; gray-matter trims the opening line's
 * language hint and closes on any line that starts with the delimiter; and
 * `changesets/parse` 1.0.0 closes on `---` followed by any whitespace. A
 * widening of the upstream kit grammar, which required the exact fence.
 * Leading indentation is still not a fence: micromark (`Indent not
 * allowed`) and gray-matter (an offset-0 `startsWith` and a `\n---` close)
 * reject it, and only `changesets/parse` accepts it. Line terminators are
 * already stripped by the preprocessor, so CRLF sources need no special
 * casing here.
 * - No closing fence, no frontmatter: the scan returns null and the
 * document parses as if the toggle were off. That is remark-frontmatter's
 * behavior too, and it is not a diagnostic — an opening fence with no
 * close IS a thematic break followed by content.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { FrontmatterFormat } from "../../MarkdownNode.ts"
import { $I } from "../identity.ts"
import type { SourceLine } from "../preprocess.ts"

/** What the fence's opening line commits the scan to. */
class FenceRule extends S.Opaque<FenceRule, { readonly brand: unique symbol }>()(
  S.Struct({
    format: FrontmatterFormat.pipe(S.annotateKey({ description: "The format selected by the opening fence." })),
    close: S.String.pipe(S.annotateKey({ description: "The exact closing fence line." }))
  }).pipe(
    $I.annotate("FenceRule", { description: "The format and exact closing fence committed to by an opening line." })
  )
) {}

const FENCES = HashMap.fromIterable<string, FenceRule>([
  ["---", FenceRule.make({ format: "yaml", close: "---" })],
  ["+++", FenceRule.make({ format: "toml", close: "+++" })],
  ["---json", FenceRule.make({ format: "json", close: "---" })]
])

/** Trailing spaces and tabs after a fence (micromark's `markdownSpace`; no other whitespace). */
const reFenceTrailingSpace = /[ \t]+$/

/** A fence line's fence spelling: the line without its trailing spaces and tabs. */
const fenceSpelling = Str.replace(reFenceTrailingSpace, "")

/** The fence rule a line opens, when the line is an opening fence. */
const openingRule = (line: string): FenceRule | undefined =>
  FENCES.pipe(HashMap.get(fenceSpelling(line)), O.getOrUndefined)

/** Whether `line` is `rule`'s closing fence, trailing spaces and tabs allowed. */
const isClosingFence = (args: { readonly line: string; readonly rule: FenceRule }): boolean =>
  fenceSpelling(args.line) === args.rule.close

/**
 * A preprocessed frontmatter capture with raw interior terminators and source boundaries.
 *
 * @see {@link FrontmatterCapture.Encoded} for fields such as `format` and `value`
 * @category models
 
 */
export class FrontmatterCapture extends S.Opaque<FrontmatterCapture, { readonly brand: unique symbol }>()(
  S.Struct({
    format: FrontmatterFormat.pipe(
      S.annotateKey({ description: "The metadata format selected by the opening fence." })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description: "Raw text between fences with original interior terminators and no fence lines."
      })
    ),
    lineCount: S.Finite.pipe(
      S.annotateKey({
        description: "Number of source lines spanned, including both fences."
      })
    ),
    endOffset: S.Finite.pipe(
      S.annotateKey({
        description: "Exclusive absolute offset of the closing fence's last character."
      })
    )
  }).pipe(
    $I.annotate("FrontmatterCapture", {
      description: "A preprocessed frontmatter capture with raw interior terminators and source boundaries."
    })
  )
) {}

export declare namespace FrontmatterCapture {
  /**
   * The plain capture record: a constructed {@link FrontmatterCapture} or an object literal with the same fields.
   *
   * @see {@link FrontmatterCapture} for the schema that checks fields such as `format` and `value`
   * @category models
   */
  export interface Encoded {
    readonly format: FrontmatterFormat
    readonly value: string
    readonly lineCount: number
    readonly endOffset: number
  }
}

/**
 * The raw text between the fences: each value line's preprocessed content,
 * joined by the source's own terminators between them (a terminator never
 * holds U+0000, so slicing it from the source is exact).
 */
const interiorValue = (args: {
  readonly lines: ReadonlyArray<SourceLine.Encoded>
  readonly closeIndex: number
  readonly text: string
}): string => {
  let value = ""
  for (let inner = 1; inner < args.closeIndex; inner += 1) {
    const current = A.getUnsafe(args.lines, inner)
    value += current.text
    if (inner + 1 < args.closeIndex) {
      value += Str.slice(current.start + current.text.length, A.getUnsafe(args.lines, inner + 1).start)(args.text)
    }
  }
  return value
}

/**
 * Scan the head of a preprocessed document for a frontmatter block.
 *
 * **Details**
 *
 * `lines` is the preprocessor's line table (U+0000 already replaced,
 * terminators stripped, absolute `start` offsets); `text` is the original
 * source, consulted only for the terminators between value lines — a
 * terminator can never contain U+0000, so slicing it from the source is
 * exact, and the value keeps CRLF interiors verbatim while the line content
 * keeps the preprocessor's U+FFFD replacement.
 *
 * Returns `null` when the document has no frontmatter — which is the common
 * case and never an error.
 *
 * @category converting
 */
export const scanFrontmatter: {
  /**
   * Data-first: pass the preprocessed lines and the original source text.
   *
   * **Example** (Capture preprocessed YAML frontmatter)
   *
   * ```ts
   * import { preprocessLines } from "../preprocess.ts"
   * import { scanFrontmatter } from "./frontmatter.ts"
   *
   * const text = "---\nname: Ada\n---\nbody"
   * const capture = scanFrontmatter(preprocessLines(text), text)
   * void [capture?.format, capture?.value, scanFrontmatter(preprocessLines("body"), "body")]
   * ```
   */
  (lines: ReadonlyArray<SourceLine.Encoded>, text: string): FrontmatterCapture | null
  /**
   * Data-last: bind the original source text for a pipe over preprocessed lines.
   *
   * **Example** (Pipe preprocessed lines into scanFrontmatter)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { preprocessLines } from "../preprocess.ts"
   * import { scanFrontmatter } from "./frontmatter.ts"
   *
   * const text = "---\nname: Ada\n---\nbody"
   * const capture = pipe(preprocessLines(text), scanFrontmatter(text))
   * void [capture?.format, capture?.value]
   * ```
   */
  (text: string): (lines: ReadonlyArray<SourceLine.Encoded>) => FrontmatterCapture | null
} = dual(2, (lines: ReadonlyArray<SourceLine.Encoded>, text: string): FrontmatterCapture | null => {
  const opening = lines[0]
  const rule = opening === undefined || opening.start !== 0 ? undefined : openingRule(opening.text)
  if (rule === undefined) {
    return null
  }
  for (let closeIndex = 1; closeIndex < lines.length; closeIndex += 1) {
    const closing = A.getUnsafe(lines, closeIndex)
    if (isClosingFence({ line: closing.text, rule })) {
      return FrontmatterCapture.make({
        format: rule.format,
        value: interiorValue({ lines, closeIndex, text }),
        lineCount: closeIndex + 1,
        endOffset: closing.start + closing.text.length
      })
    }
  }
  return null
})

/**
 * The three raw line terminators recognized by the frontmatter scanners.
 *
 * @see {@link RawNewline.Encoded} for the LF, CRLF and CR newline sequences
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const RawNewline = LiteralKit(["\n", "\r\n", "\r"]).pipe(
  $I.annotate("RawNewline", {
    description: "The three raw line terminators recognized by the frontmatter scanners."
  })
)

export type RawNewline = typeof RawNewline.Type

export declare namespace RawNewline {
  /**
   * The encoded form accepted by `RawNewline`.
   *
   * @see {@link RawNewline} for the schema that checks the LF, CRLF and CR newline sequences
   * @category models
   */
  export type Encoded = "\n" | "\r\n" | "\r"
}

/**
 * An exact raw frontmatter capture retaining value bytes, opening newline and body boundary.
 *
 * @see {@link RawFrontmatterCapture.Encoded} for fields such as `format` and `value`
 * @category models
 
 */
export class RawFrontmatterCapture extends S.Opaque<RawFrontmatterCapture, { readonly brand: unique symbol }>()(
  S.Struct({
    format: FrontmatterFormat.pipe(
      S.annotateKey({
        description: "The metadata format selected by the opening fence."
      })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description:
          "Exact source between fences, including each value line's terminator; empty and a blank value line stay distinct."
      })
    ),
    newline: RawNewline.pipe(S.annotateKey({ description: "The line terminator following the opening fence." })),
    bodyOffset: S.Finite.pipe(
      S.annotateKey({
        description: "Absolute offset after the closing fence and its terminator, where the body begins."
      })
    )
  }).pipe(
    $I.annotate("RawFrontmatterCapture", {
      description: "An exact raw frontmatter capture retaining value bytes, opening newline and body boundary."
    })
  )
) {}

export declare namespace RawFrontmatterCapture {
  /**
   * The plain raw capture record: a constructed {@link RawFrontmatterCapture} or an object literal with the same fields.
   *
   * @see {@link RawFrontmatterCapture} for the schema that checks fields such as `format` and `value`
   * @category models
   */
  export interface Encoded {
    readonly format: FrontmatterFormat
    readonly value: string
    readonly newline: RawNewline
    readonly bodyOffset: number
  }
}

/** Every raw line terminator; `\r\n` is tried first, so it is one terminator. */
const reRawTerminator = /\r\n|\r|\n/g

const decodeRawNewline = S.decodeUnknownResult(RawNewline)

/**
 * Where the line starting at `from` ends, and where the next one starts:
 * equal at the end of `source`, where the last line has no terminator.
 */
const lineBounds = (args: {
  readonly source: string
  readonly from: number
}): readonly [lineEnd: number, next: number] => {
  reRawTerminator.lastIndex = args.from
  const terminator = reRawTerminator.exec(args.source)
  return terminator === null
    ? [args.source.length, args.source.length]
    : [terminator.index, terminator.index + terminator[0].length]
}

/**
 * Scan the lines after the opening fence for `rule`'s closing fence,
 * capturing everything between the two.
 */
const closingFence = (args: {
  readonly source: string
  readonly rule: FenceRule
  readonly newline: RawNewline
  readonly valueStart: number
}): O.Option<RawFrontmatterCapture> => {
  for (let lineStart = args.valueStart; ;) {
    const [lineEnd, next] = lineBounds({ source: args.source, from: lineStart })
    if (isClosingFence({ line: Str.slice(lineStart, lineEnd)(args.source), rule: args.rule })) {
      return RawFrontmatterCapture.makeOption({
        format: args.rule.format,
        value: Str.slice(args.valueStart, lineStart)(args.source),
        newline: args.newline,
        bodyOffset: next
      })
    }
    if (next === lineEnd) {
      return O.none()
    }
    lineStart = next
  }
}

/**
 * Captures frontmatter from raw source with exact offsets for string-level
 * splitting and joining.
 *
 * **Details**
 *
 * Uses the same closed fence grammar as {@link scanFrontmatter}, over
 * unpreprocessed bytes, returning exact offsets. The two scans agree on every
 * input about WHETHER a block exists
 * (the preprocessor's substitutions are length-preserving and can only break
 * a fence match both scans require); this one exists for the string-level
 * split/join surface, whose contract is byte exactness.
 *
 * Returns `Option.none()` when the document has no frontmatter — no fence at
 * offset 0, or an opening fence with no closing fence, which per the grammar
 * is not frontmatter at all.
 *
 * **Example** (Preserve raw terminators and locate the body)
 *
 * ```ts
 * import { scanRawFrontmatter } from "./frontmatter.ts";
 * import * as O from "effect/Option";
 *
 * const source = "---\r\nname: Ada\r\n---\r\nbody";
 * const capture = O.getOrThrow(scanRawFrontmatter(source));
 * void (capture.format)
 * void (capture.value === "name: Ada\r\n")
 * void (capture.bodyOffset)
 * void (O.isNone(scanRawFrontmatter("---\nno closing fence")))
 * ```
 *
 * @category converting
 */
export const scanRawFrontmatter = (source: string): O.Option<RawFrontmatterCapture> => {
  // The opening fence line: source up to the first terminator. It must be
  // a fence (trailing spaces and tabs allowed) and must be terminated — a
  // closing fence needs somewhere to live.
  const [openingEnd, valueStart] = lineBounds({ source, from: 0 })
  const rule = openingRule(Str.slice(0, openingEnd)(source))
  if (rule === undefined || valueStart === openingEnd) {
    return O.none()
  }
  const newline = Result.getOrThrow(decodeRawNewline(Str.slice(openingEnd, valueStart)(source)))
  return closingFence({ source, rule, newline, valueStart })
}
