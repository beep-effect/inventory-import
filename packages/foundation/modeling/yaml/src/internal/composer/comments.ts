/**
 * Attaches comments to the AST nodes they belong to: an own-line comment before a node, a trailing comment after it. No comment is dropped: each one lands on exactly one node or on the document.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-comments-on-nodes.md
import * as O from "@beep/utils/Option"

import type { YamlNode } from "../../YamlNode.ts"
import { YamlAlias, YamlMap, YamlScalar, YamlSeq } from "../../YamlNode.ts"
import { $I } from "../identity.ts"
import { isBlank } from "../text.ts"

const isYamlAlias = S.is(YamlAlias)
const isYamlMap = S.is(YamlMap)
const isYamlScalar = S.is(YamlScalar)
const isYamlSeq = S.is(YamlSeq)

/**
 * Optional node comment fields merged during composition.
 *
 * **Details**
 *
 * The comment field triple accepted by {@link withCommentFields}.
 *
 * **Example** (Decode optional node comments)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { CommentFields } from "./comments.ts"
 *
 * const fields = await S.decodeEffect(CommentFields)({ commentBefore: " heading", spaceBefore: true }).pipe(Effect.runPromise)
 * fields.commentBefore // => " heading"
 * fields.spaceBefore // => true
 * ```
 *
 * @see {@link CommentFields.Encoded} for fields such as `commentBefore` and `comment`
 * @category models
 */
export class CommentFields extends S.Opaque<CommentFields, { readonly brand: unique symbol }>()(
  S.Struct({
    commentBefore: S.String.pipe(S.optionalKey, S.annotateKey({ description: "Own-line comments leading the node." })),
    comment: S.String.pipe(S.optionalKey, S.annotateKey({ description: "Comments trailing the node." })),
    spaceBefore: S.Boolean.pipe(
      S.optionalKey,
      S.annotateKey({ description: "A stylistic blank line preceding the node." })
    )
  }).pipe($I.annotate("CommentFields", { description: "Optional node comment fields merged during composition." }))
) {}

export declare namespace CommentFields {
  /**
   * `CommentFields` as it is encoded.
   *
   * @see {@link CommentFields} for the schema that checks fields such as `commentBefore` and `comment`
   * @category models
   */
  export interface Encoded {
    readonly commentBefore?: string
    readonly comment?: string
    readonly spaceBefore?: boolean
  }
}

/**
 * The leading comment fields for an item: its joined `commentBefore` (when
 * any) and `spaceBefore` (only when set).
 *
 * **Example** (Build leading fields)
 *
 * ```ts
 * import * as P from "effect/Predicate"
 * import * as O from "effect/Option"
 * import { leadingCommentFields } from "./comments.ts"
 *
 * const fields = leadingCommentFields(O.some(" head"), false)
 * fields.commentBefore // => " head"
 * P.hasProperty(fields, "spaceBefore") // => false
 * ```
 *
 * @category constructors
 */
export const leadingCommentFields: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Build leading fields in a pipe)
   *
   * ```ts
   * import * as P from "effect/Predicate"
   * import * as O from "effect/Option"
   * import { leadingCommentFields } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * const fields = pipe(O.some(" head"), leadingCommentFields(false))
   * fields.commentBefore // => " head"
   * P.hasProperty(fields, "spaceBefore") // => false
   * ```
   */
  (spaceBefore: boolean): (commentBefore: O.Option<string>) => CommentFields
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Build leading fields)
   *
   * ```ts
   * import * as P from "effect/Predicate"
   * import * as O from "effect/Option"
   * import { leadingCommentFields } from "./comments.ts"
   *
   * const fields = leadingCommentFields(O.some(" head"), false)
   * fields.commentBefore // => " head"
   * P.hasProperty(fields, "spaceBefore") // => false
   * ```
   */
  (commentBefore: O.Option<string>, spaceBefore: boolean): CommentFields
} = dual(2, (commentBefore: O.Option<string>, spaceBefore: boolean): CommentFields =>
  CommentFields.make({
    ...O.getSomesStruct({ commentBefore }),
    ...(spaceBefore ? { spaceBefore: true } : {})
  })
)

/**
 * Own-line comment awaiting attribution, shared by block and flow composition.
 *
 * **Details**
 *
 * An own-line comment awaiting attribution to the item that follows it.
 *
 * **Example** (Hold a pending comment)
 *
 * ```ts
 * import { PendingComment } from "./comments.ts"
 *
 * const pending = PendingComment.make({ text: " note", offset: 4, blankAbove: false })
 * pending.text // => " note"
 * ```
 *
 * @see {@link PendingComment.Encoded} for fields such as `offset` and `text`
 * @category models
 */
export class PendingComment extends S.Opaque<PendingComment, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "Raw comment text awaiting attribution." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "Source offset of the pending comment." })),
    blankAbove: S.Boolean.pipe(S.annotateKey({ description: "Whether a blank line precedes this comment." }))
  }).pipe(
    $I.annotate("PendingComment", {
      description: "Own-line comment awaiting attribution, shared by block and flow composition."
    })
  )
) {}

export declare namespace PendingComment {
  /**
   * `PendingComment` as it is encoded.
   *
   * @see {@link PendingComment} for the schema that checks fields such as `offset` and `text`
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly text: string
    readonly blankAbove: boolean
  }
}

/**
 * Joins a run of pending comments: `\n` between lines, and an extra `\n` for
 * each comment with a blank line above it. `None` for an empty run.
 *
 * **Example** (Join a comment run with an embedded blank)
 *
 * ```ts
 * import { joinPendingComments, PendingComment } from "./comments.ts"
 * import * as O from "effect/Option"
 *
 * const joined = joinPendingComments([
 *   PendingComment.make({ text: " a", offset: 0, blankAbove: false }),
 *   PendingComment.make({ text: " b", offset: 5, blankAbove: true }),
 * ])
 * O.getOrNull(joined) // => " a\n\n b"
 * ```
 *
 * @category formatting
 */
export const joinPendingComments = (parts: ReadonlyArray<PendingComment>): O.Option<string> => {
  const [first, ...rest] = parts
  if (P.isUndefined(first)) return O.none()
  let out = first.text
  for (const part of rest) {
    out += part.blankAbove ? `\n\n${part.text}` : `\n${part.text}`
  }
  return O.some(out)
}

type SpanPredicate = {
  (start: number, end: number): (text: string) => boolean
  (text: string, start: number, end: number): boolean
}

const spanPredicate = (test: (gap: string) => boolean): SpanPredicate =>
  dual(
    3,
    (text: string, start: number, end: number): boolean =>
      start >= 0 && test(Str.slice(Math.max(0, start), Math.max(0, end))(text))
  )

/**
 * True when the source text between `start` (exclusive of its line) and `end`
 * contains at least one blank line (a newline followed, after optional
 * horizontal whitespace, by another newline).
 *
 * **Example** (Detect a blank line between source spans)
 *
 * ```ts
 * import { hasBlankLineBetween } from "./comments.ts"
 *
 * const text = "a: 1\n \n b: 2"
 * hasBlankLineBetween(text, 4, 8) // => true
 * hasBlankLineBetween(text, 0, 4) // => false
 * ```
 *
 * @category predicates
 */
export const hasBlankLineBetween: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Detect a blank line between source spans in a pipe)
   *
   * ```ts
   * import { hasBlankLineBetween } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * const text = "a: 1\n \n b: 2"
   * pipe(text, hasBlankLineBetween(4, 8)) // => true
   * hasBlankLineBetween(text, 0, 4) // => false
   * ```
   */
  (start: number, end: number): (text: string) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Detect a blank line between source spans)
   *
   * ```ts
   * import { hasBlankLineBetween } from "./comments.ts"
   *
   * const text = "a: 1\n \n b: 2"
   * hasBlankLineBetween(text, 4, 8) // => true
   * hasBlankLineBetween(text, 0, 4) // => false
   * ```
   */
  (text: string, start: number, end: number): boolean
} = spanPredicate((gap) => /(?:\r\n|\r(?!\n)|\n)[ \t]*(?:\r\n|\r|\n)/.test(gap))

/**
 * True when there is no line break between `start` and `end` in `text`.
 *
 * **Example** (Compare spans across a line break)
 *
 * ```ts
 * import { sameLineSpan } from "./comments.ts"
 *
 * const text = "a: 1\nb: 2"
 * sameLineSpan(text, 0, 4) // => true
 * sameLineSpan(text, 0, 6) // => false
 * ```
 *
 * @category predicates
 */
export const sameLineSpan: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compare spans across a line break in a pipe)
   *
   * ```ts
   * import { sameLineSpan } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * const text = "a: 1\nb: 2"
   * pipe(text, sameLineSpan(0, 4)) // => true
   * sameLineSpan(text, 0, 6) // => false
   * ```
   */
  (start: number, end: number): (text: string) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compare spans across a line break)
   *
   * ```ts
   * import { sameLineSpan } from "./comments.ts"
   *
   * const text = "a: 1\nb: 2"
   * sameLineSpan(text, 0, 4) // => true
   * sameLineSpan(text, 0, 6) // => false
   * ```
   */
  (text: string, start: number, end: number): boolean
} = spanPredicate((gap) => !/[\r\n]/.test(gap))

/**
 * The index of the last character before `offset` that is not a space or
 * tab — nor, when `acrossLines` holds, a line break. `-1` when the scan runs
 * off the start of the text.
 *
 * **Example** (Scan back past blanks)
 *
 * ```ts
 * import { lastNonBlankBefore } from "./comments.ts"
 *
 * lastNonBlankBefore("a:\n  b", 5, false) // => 2
 * lastNonBlankBefore("a:\n  b", 5, true) // => 1
 * ```
 *
 * @category getters
 */
export const lastNonBlankBefore: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Scan back past blanks in a pipe)
   *
   * ```ts
   * import { lastNonBlankBefore } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe("a:\n  b", lastNonBlankBefore(5, false)) // => 2
   * lastNonBlankBefore("a:\n  b", 5, true) // => 1
   * ```
   */
  (offset: number, acrossLines: boolean): (text: string) => number
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Scan back past blanks)
   *
   * ```ts
   * import { lastNonBlankBefore } from "./comments.ts"
   *
   * lastNonBlankBefore("a:\n  b", 5, false) // => 2
   * lastNonBlankBefore("a:\n  b", 5, true) // => 1
   * ```
   */
  (text: string, offset: number, acrossLines: boolean): number
} = dual(3, (text: string, offset: number, acrossLines: boolean): number => {
  let i = offset - 1
  while (i >= 0) {
    const ch = text[i]
    if (ch === " " || ch === "\t" || (acrossLines && (ch === "\n" || ch === "\r"))) {
      i--
      continue
    }
    return i
  }
  return -1
})

/**
 * True when only horizontal whitespace precedes `offset` on its line — i.e.
 * the token at `offset` starts its own line.
 *
 * **Details**
 *
 * Purely local, so it stays
 * correct even when a preceding node's span over-extends past line ends.
 *
 * **Example** (Distinguish leading and trailing comments)
 *
 * ```ts
 * import { isOwnLineAt } from "./comments.ts"
 *
 * isOwnLineAt("  # heading", 2) // => true
 * isOwnLineAt("a: 1 # tail", 5) // => false
 * ```
 *
 * @category predicates
 */
export const isOwnLineAt: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Distinguish leading and trailing comments in a pipe)
   *
   * ```ts
   * import { isOwnLineAt } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe("  # heading", isOwnLineAt(2)) // => true
   * isOwnLineAt("a: 1 # tail", 5) // => false
   * ```
   */
  (offset: number): (text: string) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Distinguish leading and trailing comments)
   *
   * ```ts
   * import { isOwnLineAt } from "./comments.ts"
   *
   * isOwnLineAt("  # heading", 2) // => true
   * isOwnLineAt("a: 1 # tail", 5) // => false
   * ```
   */
  (text: string, offset: number): boolean
} = dual(2, (text: string, offset: number): boolean => {
  const i = lastNonBlankBefore(text, offset, false)
  return i < 0 || text[i] === "\n" || text[i] === "\r"
})

/**
 * True when the only thing before `offset` on its line is a block indicator —
 * `?`, `:` or `-` — plus whitespace.
 *
 * **Details**
 *
 * Such a comment sits on an indicator line
 * with its node BELOW, so it leads that node rather than trailing whatever
 * came before (`? # c` / ` - seq1`). Without this, the `? ` prefix makes the
 * comment look like a trailing comment on the previous entry.
 *
 * **Example** (Recognize a comment following an indicator)
 *
 * ```ts
 * import { isAfterIndicatorOnly } from "./comments.ts"
 *
 * isAfterIndicatorOnly("? # key comment", 2) // => true
 * isAfterIndicatorOnly("a: # value comment", 3) // => false
 * ```
 *
 * @category predicates
 */
export const isAfterIndicatorOnly: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Recognize a comment following an indicator in a pipe)
   *
   * ```ts
   * import { isAfterIndicatorOnly } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe("? # key comment", isAfterIndicatorOnly(2)) // => true
   * isAfterIndicatorOnly("a: # value comment", 3) // => false
   * ```
   */
  (offset: number): (text: string) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Recognize a comment following an indicator)
   *
   * ```ts
   * import { isAfterIndicatorOnly } from "./comments.ts"
   *
   * isAfterIndicatorOnly("? # key comment", 2) // => true
   * isAfterIndicatorOnly("a: # value comment", 3) // => false
   * ```
   */
  (text: string, offset: number): boolean
} = dual(2, (text: string, offset: number): boolean => {
  const indicatorAt = lastNonHorizontalSpaceAtOrBefore(text, offset - 1)
  if (indicatorAt < 0 || !isBlockIndicatorChar(text[indicatorAt])) return false
  const beforeIndicator = lastNonHorizontalSpaceAtOrBefore(text, indicatorAt - 1)
  return beforeIndicator < 0 || isLineBreakChar(text[beforeIndicator])
})

const lastNonHorizontalSpaceAtOrBefore: {
  (text: string, from: number): number
  (from: number): (text: string) => number
} = dual(2, (text: string, from: number): number => {
  let i = from
  while (i >= 0 && (text[i] === " " || text[i] === "\t")) i--
  return i
})

const isBlockIndicatorChar = (ch: string | undefined): boolean => ch === "?" || ch === "-" || ch === ":"

const isLineBreakChar = (ch: string | undefined): boolean => ch === "\n" || ch === "\r"

/**
 * True when the line immediately above the line containing `offset` is blank
 * (empty or horizontal whitespace only).
 *
 * **Details**
 *
 * Purely local — see
 * {@link isOwnLineAt} for why span-based gap checks are not used.
 *
 * **Example** (Inspect the line preceding a comment)
 *
 * ```ts
 * import { hasBlankLineAbove } from "./comments.ts"
 *
 * hasBlankLineAbove("a: 1\n \n# next", 8) // => true
 * hasBlankLineAbove("a: 1\n# next", 5) // => false
 * ```
 *
 * @category predicates
 */
export const hasBlankLineAbove: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Inspect the line preceding a comment in a pipe)
   *
   * ```ts
   * import { hasBlankLineAbove } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe("a: 1\n \n# next", hasBlankLineAbove(8)) // => true
   * hasBlankLineAbove("a: 1\n# next", 5) // => false
   * ```
   */
  (offset: number): (text: string) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Inspect the line preceding a comment)
   *
   * ```ts
   * import { hasBlankLineAbove } from "./comments.ts"
   *
   * hasBlankLineAbove("a: 1\n \n# next", 8) // => true
   * hasBlankLineAbove("a: 1\n# next", 5) // => false
   * ```
   */
  (text: string, offset: number): boolean
} = dual(2, (text: string, offset: number): boolean => blankLineAboveStart(text, offset) >= 0)

/**
 * Start offset of the blank line immediately above the line containing
 * `offset`, or `-1` when that line is not blank. The offset form of
 * {@link hasBlankLineAbove}, for callers that must locate the blank line
 * (e.g. to test whether it falls inside a preceding scalar token's span).
 *
 * **Example** (Locate a preceding stylistic blank line)
 *
 * ```ts
 * import { blankLineAboveStart } from "./comments.ts"
 *
 * blankLineAboveStart("a: 1\n \n# next", 8) // => 5
 * blankLineAboveStart("a: 1\n# next", 5) // => -1
 * ```
 *
 * @category getters
 */
export const blankLineAboveStart: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Locate a preceding stylistic blank line in a pipe)
   *
   * ```ts
   * import { blankLineAboveStart } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe("a: 1\n \n# next", blankLineAboveStart(8)) // => 5
   * blankLineAboveStart("a: 1\n# next", 5) // => -1
   * ```
   */
  (offset: number): (text: string) => number
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Locate a preceding stylistic blank line)
   *
   * ```ts
   * import { blankLineAboveStart } from "./comments.ts"
   *
   * blankLineAboveStart("a: 1\n \n# next", 8) // => 5
   * blankLineAboveStart("a: 1\n# next", 5) // => -1
   * ```
   */
  (text: string, offset: number): number
} = dual(2, (text: string, offset: number): number => {
  const before = Math.max(0, offset - 1)
  const lineBreak = lineBreakBefore(text, before)
  if (lineBreak < 0) return -1
  const prevEnd = text[lineBreak] === "\n" && text[lineBreak - 1] === "\r" ? lineBreak - 1 : lineBreak
  const prevBreak = prevEnd > 0 ? lineBreakBefore(text, prevEnd - 1) : -1
  const prevLine = Str.slice(prevBreak + 1, prevEnd)(text)
  return isBlank(prevLine) ? prevBreak + 1 : -1
})

function deepestTrailingScalar(node: YamlNode): YamlScalar | undefined {
  let current: YamlNode | undefined = node
  while (P.isNotUndefined(current)) {
    if (isYamlScalar(current)) return current
    if (isYamlAlias(current)) return undefined
    current = lastCollectionChild(current)
  }
  return undefined
}

function lastCollectionChild(node: YamlMap | YamlSeq): YamlNode | undefined {
  if (isYamlSeq(node)) return node.items[node.items.length - 1]
  const last = node.items[node.items.length - 1]
  return P.isUndefined(last) ? undefined : P.isNullish(last.value) ? last.key : last.value
}

/**
 * True when the blank line immediately above `offset` is CONTENT of the
 * preceding keep-chomp block scalar, not a stylistic blank.
 *
 * **Details**
 *
 * Under `+`
 * chomping the trailing line breaks are part of the scalar's VALUE (the
 * composer already stores them there), so recording the same blank line as
 * `spaceBefore` (or a leading-blank embed on a terminal comment run) would
 * double-count it: emission renders both the kept newline and the stylistic
 * blank, growing the document on every format pass. Clip/strip scalars are
 * deliberately NOT excluded — their emission drops the trailing blank from
 * the value, so the `spaceBefore` capture is exactly what re-creates it.
 *
 * `prev` is the last composed node before `offset` (a pair's value, a seq
 * item); the check descends to its deepest trailing scalar and requires the
 * blank line to start inside that scalar's token span.
 *
 * **Example** (Identify a blank line owned by a keep-chomp scalar)
 *
 * ```ts
 * import { blankAboveIsKeepChompContent } from "./comments.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const text = "a: |+\n  value\n\nb: 2"
 * const scalar = YamlScalar.make({
 *   value: "value\n\n", style: "block-literal", chomp: "keep", offset: 3, length: 12
 * })
 * blankAboveIsKeepChompContent(text, 15, scalar) // => true
 * blankAboveIsKeepChompContent(text, 15, undefined) // => false
 * ```
 *
 * @category predicates
 */
export const blankAboveIsKeepChompContent: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Identify a blank line owned by a keep-chomp scalar in a pipe)
   *
   * ```ts
   * import { blankAboveIsKeepChompContent } from "./comments.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const text = "a: |+\n  value\n\nb: 2"
   * const scalar = YamlScalar.make({
   *   value: "value\n\n", style: "block-literal", chomp: "keep", offset: 3, length: 12
   * })
   * pipe(text, blankAboveIsKeepChompContent(15, scalar)) // => true
   * blankAboveIsKeepChompContent(text, 15, undefined) // => false
   * ```
   */
  (offset: number, prev: YamlNode | undefined): (text: string) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Identify a blank line owned by a keep-chomp scalar)
   *
   * ```ts
   * import { blankAboveIsKeepChompContent } from "./comments.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const text = "a: |+\n  value\n\nb: 2"
   * const scalar = YamlScalar.make({
   *   value: "value\n\n", style: "block-literal", chomp: "keep", offset: 3, length: 12
   * })
   * blankAboveIsKeepChompContent(text, 15, scalar) // => true
   * blankAboveIsKeepChompContent(text, 15, undefined) // => false
   * ```
   */
  (text: string, offset: number, prev: YamlNode | undefined): boolean
} = dual(3, (text: string, offset: number, prev: YamlNode | undefined): boolean => {
  if (P.isUndefined(prev)) return false
  const scalar = deepestTrailingScalar(prev)
  if (P.isUndefined(scalar) || scalar.chomp !== "keep") return false
  if (scalar.style !== "block-literal" && scalar.style !== "block-folded") return false
  const start = blankLineAboveStart(text, offset)
  return start >= scalar.offset && start < scalar.offset + scalar.length
})

const lineEndFrom =
  (text: string) =>
  (from: number): number => {
    let end = from
    while (end < text.length && !isLineBreakChar(text[end])) end++
    return end
  }

const lineBreakWidthAt =
  (text: string) =>
  (at: number): number =>
    text[at] === "\r" && text[at + 1] === "\n" ? 2 : 1

/**
 * True when the line immediately below the line containing `offset` is blank
 * (empty or horizontal whitespace only) AND is itself followed by another
 * line.
 *
 * **Details**
 *
 * Purely local, the mirror of {@link hasBlankLineAbove} — used to embed
 * a blank line AFTER a comment run as a trailing empty line in the stored
 * comment string.
 *
 * **Example** (Require a line after the blank below a comment)
 *
 * ```ts
 * import { hasBlankLineBelow } from "./comments.ts"
 *
 * hasBlankLineBelow("# heading\n\na: 1", 0) // => true
 * hasBlankLineBelow("# heading\n", 0) // => false
 * ```
 *
 * @category predicates
 */
export const hasBlankLineBelow: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Require a line after the blank below a comment in a pipe)
   *
   * ```ts
   * import { hasBlankLineBelow } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe("# heading\n\na: 1", hasBlankLineBelow(0)) // => true
   * hasBlankLineBelow("# heading\n", 0) // => false
   * ```
   */
  (offset: number): (text: string) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Require a line after the blank below a comment)
   *
   * ```ts
   * import { hasBlankLineBelow } from "./comments.ts"
   *
   * hasBlankLineBelow("# heading\n\na: 1", 0) // => true
   * hasBlankLineBelow("# heading\n", 0) // => false
   * ```
   */
  (text: string, offset: number): boolean
} = dual(2, (text: string, offset: number): boolean => {
  const lineEnd = lineEndFrom(text)(Math.max(0, offset))
  if (lineEnd >= text.length) return false
  const nextStart = lineEnd + lineBreakWidthAt(text)(lineEnd)
  const nextEnd = lineEndFrom(text)(nextStart)
  return nextEnd < text.length && isBlank(Str.slice(nextStart, nextEnd)(text))
})

/**
 * The stored text of a comment token: the RAW post-`#` slice, reference
 * parity with the `yaml` npm package — `# section` stores `" section"`,
 * `#no-space` stores `"no-space"`, `#   aligned` keeps its alignment.
 *
 * **Details**
 *
 * The one reserved string is `""`, which encodes an embedded blank line
 * inside a joined comment run — so a spaces-only raw slice stores with ONE
 * extra trailing space and the renderers strip it back off. A bare `#`
 * (raw `""`) stores `" "`, `# ` (raw `" "`) stores `"  "`, and so on; the
 * escape is injective, so every comment spelling roundtrips byte-intact.
 * Raw storage is what makes byte-intact roundtrip possible; trimming would
 * canonicalize every comment to `# text`.
 *
 * **Example** (Preserve comment spacing and escape a bare marker)
 *
 * ```ts
 * import { rawCommentText } from "./comments.ts"
 *
 * rawCommentText("# section") // => " section"
 * rawCommentText("#") // => " "
 * ```
 *
 * @category converting
 */
export function rawCommentText(source: string): string {
  const raw = Str.startsWith("#")(source) ? Str.slice(1)(source) : source
  return /^ *$/.test(raw) ? `${raw} ` : raw
}

/**
 * Join two optional comment blocks with a newline.
 *
 * **Example** (Join a leading comment run)
 *
 * ```ts
 * import { joinComments } from "./comments.ts"
 *
 * joinComments(" first", " second") // => " first\n second"
 * joinComments(undefined, " heading") // => " heading"
 * ```
 *
 * @category formatting
 */
export const joinComments: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Join a leading comment run in a pipe)
   *
   * ```ts
   * import { joinComments } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe(" first", joinComments(" second")) // => " first\n second"
   * joinComments(undefined, " heading") // => " heading"
   * ```
   */
  (b: string): (a: string | undefined) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Join a leading comment run)
   *
   * ```ts
   * import { joinComments } from "./comments.ts"
   *
   * joinComments(" first", " second") // => " first\n second"
   * joinComments(undefined, " heading") // => " heading"
   * ```
   */
  (a: string | undefined, b: string): string
} = dual(2, (a: string | undefined, b: string): string => (P.isUndefined(a) ? b : `${a}\n${b}`))

/**
 * Zero-based column of `offset` within its line.
 *
 * **Details**
 *
 * A byte-order mark at the
 * line start occupies no column — the lexer's convention — so a
 * BOM-prefixed root mapping's content column is `0`, not `1`, and its
 * terminal own-line comment is not mistaken for one escaping a nested map.
 *
 * **Example** (Ignore a byte-order mark at the line start)
 *
 * ```ts
 * import { columnAt } from "./comments.ts"
 *
 * columnAt("\uFEFFa: 1", 1) // => 0
 * columnAt("a: 1\n  b: 2", 7) // => 2
 * ```
 *
 * @category getters
 */
export const columnAt: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Ignore a byte-order mark at the line start in a pipe)
   *
   * ```ts
   * import { columnAt } from "./comments.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe("\uFEFFa: 1", columnAt(1)) // => 0
   * columnAt("a: 1\n  b: 2", 7) // => 2
   * ```
   */
  (offset: number): (text: string) => number
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Ignore a byte-order mark at the line start)
   *
   * ```ts
   * import { columnAt } from "./comments.ts"
   *
   * columnAt("\uFEFFa: 1", 1) // => 0
   * columnAt("a: 1\n  b: 2", 7) // => 2
   * ```
   */
  (text: string, offset: number): number
} = dual(2, (text: string, offset: number): number => {
  if (offset <= 0) return 0
  const lineStart = lineBreakBefore(text, offset - 1) + 1
  const bom = text[lineStart] === "\uFEFF" && offset > lineStart ? 1 : 0
  return offset - lineStart - bom
})

/**
 * Comment disowned by a collection for its enclosing scope.
 *
 * **Details**
 *
 * A comment that outlived its collection: it sat after the collection's last
 * entry at a column SHALLOWER than the collection's content, so it belongs
 * to an outer scope (reference parity — a column-0 `# tail` between a nested
 * block and the next root key documents the next root key, not the nested
 * block).
 *
 * Escaped comments ride `ComposerState` up one level, where the
 * enclosing composer re-injects them into its own item stream.
 *
 * **Example** (Decode a comment escaping to an outer scope)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { EscapedComment } from "./comments.ts"
 *
 * const comment = await S.decodeEffect(EscapedComment)({ text: " tail", offset: 24 }).pipe(Effect.runPromise)
 * comment.text // => " tail"
 * comment.offset // => 24
 * ```
 *
 * @see {@link EscapedComment.Encoded} for the `text` and `offset` fields
 * @category models
 */
export class EscapedComment extends S.Opaque<EscapedComment, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "Raw post-indicator comment text." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "Source offset of the disowned comment." }))
  }).pipe($I.annotate("EscapedComment", { description: "Comment disowned by a collection for its enclosing scope." }))
) {}

export declare namespace EscapedComment {
  /**
   * `EscapedComment` as it is encoded.
   *
   * @see {@link EscapedComment} for the schema that checks the `text` and `offset` fields
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly offset: number
  }
}

/**
 * Rebuild `node` with the given comment fields merged in (existing fields are
 * kept unless overridden; `commentBefore`/`comment` join with a newline when
 * both sides are present). Every node class carries the triple, aliases
 * included.
 *
 * **Example** (Merge trailing comments without mutating the scalar)
 *
 * ```ts
 * import { CommentFields, withCommentFields } from "./comments.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const scalar = YamlScalar.make({
 *   value: "value", style: "plain", comment: " first", offset: 0, length: 5
 * })
 * const rebuilt = withCommentFields(scalar, CommentFields.make({ comment: " second", spaceBefore: true }))
 * rebuilt.comment // => " first\n second"
 * rebuilt.spaceBefore // => true
 * scalar.comment // => " first"
 * ```
 *
 * @category combinators
 */
export const withCommentFields: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Merge trailing comments without mutating the scalar in a pipe)
   *
   * ```ts
   * import { CommentFields, withCommentFields } from "./comments.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const scalar = YamlScalar.make({
   *   value: "value", style: "plain", comment: " first", offset: 0, length: 5
   * })
   * const rebuilt = pipe(scalar, withCommentFields(CommentFields.make({ comment: " second", spaceBefore: true })))
   * rebuilt.comment // => " first\n second"
   * rebuilt.spaceBefore // => true
   * scalar.comment // => " first"
   * ```
   */
  (fields: CommentFields): (node: YamlNode) => YamlNode
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Merge trailing comments without mutating the scalar)
   *
   * ```ts
   * import { CommentFields, withCommentFields } from "./comments.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const scalar = YamlScalar.make({
   *   value: "value", style: "plain", comment: " first", offset: 0, length: 5
   * })
   * const rebuilt = withCommentFields(scalar, CommentFields.make({ comment: " second", spaceBefore: true }))
   * rebuilt.comment // => " first\n second"
   * rebuilt.spaceBefore // => true
   * scalar.comment // => " first"
   * ```
   */
  (node: YamlNode, fields: CommentFields): YamlNode
} = dual(2, (node: YamlNode, fields: CommentFields): YamlNode => {
  if (isYamlScalar(node)) {
    return YamlScalar.make({
      value: node.value,
      style: node.style,
      ...O.getSomesStruct({
        tag: O.fromUndefinedOr(node.tag),
        anchor: O.fromUndefinedOr(node.anchor),
        ...mergedCommentFields(node, fields),
        chomp: O.fromUndefinedOr(node.chomp),
        blockIndent: O.fromUndefinedOr(node.blockIndent),
        raw: O.fromUndefinedOr(node.raw),
        sourceMultiline: O.fromUndefinedOr(node.sourceMultiline)
      }),

      offset: node.offset,
      length: node.length
    })
  }
  if (isYamlMap(node)) {
    return YamlMap.make({ items: node.items, ...collectionFieldsWithComments({ node, fields }) })
  }
  if (isYamlSeq(node)) {
    return YamlSeq.make({ items: node.items, ...collectionFieldsWithComments({ node, fields }) })
  }
  return YamlAlias.make({
    name: node.name,
    ...O.getSomesStruct(mergedCommentFields(node, fields)),
    offset: node.offset,
    length: node.length
  })
})

type CommentFieldsView = S.Struct.Type<typeof CommentFields.fields>

const collectionFieldsWithComments = ({
  node,
  fields
}: {
  readonly node: YamlMap | YamlSeq
  readonly fields: CommentFields
}) => ({
  style: node.style,
  ...O.getSomesStruct({
    tag: O.fromUndefinedOr(node.tag),
    anchor: O.fromUndefinedOr(node.anchor),
    ...mergedCommentFields(node, fields),
    sourceMultiline: O.fromUndefinedOr(node.sourceMultiline)
  }),
  offset: node.offset,
  length: node.length
})

const mergedCommentFields: {
  (
    existing: CommentFieldsView,
    incoming: CommentFields
  ): {
    readonly commentBefore: O.Option<string>
    readonly comment: O.Option<string>
    readonly spaceBefore: O.Option<boolean>
  }
  (incoming: CommentFields): (existing: CommentFieldsView) => {
    readonly commentBefore: O.Option<string>
    readonly comment: O.Option<string>
    readonly spaceBefore: O.Option<boolean>
  }
} = dual(
  2,
  (
    existing: CommentFieldsView,
    incoming: CommentFields
  ): {
    readonly commentBefore: O.Option<string>
    readonly comment: O.Option<string>
    readonly spaceBefore: O.Option<boolean>
  } => {
    const commentBefore = P.isNotUndefined(incoming.commentBefore)
      ? P.isNotUndefined(existing.commentBefore)
        ? `${existing.commentBefore}\n${incoming.commentBefore}`
        : incoming.commentBefore
      : existing.commentBefore
    const comment = P.isNotUndefined(incoming.comment)
      ? P.isNotUndefined(existing.comment)
        ? `${existing.comment}\n${incoming.comment}`
        : incoming.comment
      : existing.comment
    return {
      commentBefore: O.fromUndefinedOr(commentBefore),
      comment: O.fromUndefinedOr(comment),
      spaceBefore: O.orElse(O.fromUndefinedOr(incoming.spaceBefore), () => O.fromUndefinedOr(existing.spaceBefore))
    }
  }
)

/**
 * Last CR or LF at or before the clamped UTF-16 offset.
 *
 * **Example** (Locate a preceding line break)
 *
 * ```ts
 * import { lineBreakBefore } from "./comments.ts"
 * lineBreakBefore("a\nb", 2) // => 1
 * ```
 *
 * @category getters
 */
export const lineBreakBefore: {
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Locate a preceding line break)
   *
   * ```ts
   * import { lineBreakBefore } from "./comments.ts"
   * lineBreakBefore("a\nb", 2) // => 1
   * ```
   */
  (text: string, from: number): number
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Locate a preceding line break in a pipe)
   *
   * ```ts
   * import { lineBreakBefore } from "./comments.ts"
   * import { pipe } from "effect/Function"
   * pipe("a\nb", lineBreakBefore(2)) // => 1
   * ```
   */
  (from: number): (text: string) => number
} = dual(2, (text: string, from: number): number => {
  let at = Num.clamp(from, { minimum: 0, maximum: text.length - 1 })
  while (at >= 0 && text[at] !== "\n" && text[at] !== "\r") at--
  return at
})
