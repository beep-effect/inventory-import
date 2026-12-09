/**
 * Folds and escapes scalar text for emission: line folding, block scalar headers and double-quoted escapes. Folded text reads back to the same value it was folded from.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { replaceWith } from "@beep/utils/Str"

/**
 * Folds a logical scalar line at safe spaces while preserving its YAML value.
 *
 * **Details**
 *
 * Column-based line folding for a single logical scalar line (YAML 1.2 flow
 * folding, §7.3 / §8.2.1). Breaks the content at "safe" single-space
 * boundaries — a space whose neighbours are neither spaces nor tabs — so each inserted
 * line break is a *semantically transparent* fold: on read, a lone break
 * between non-empty lines at the same indent folds back to a single space, and
 * the leading indentation of continuation lines is absorbed as separation
 * whitespace. The original space at the break point is consumed, replaced by
 * the break, so no content whitespace is added or lost.
 *
 * Continuation lines are prefixed with `indent`. `indentAtStart` is the column
 * the first line begins at (its content is already `indentAtStart` columns in),
 * used only to budget the first line; it is approximate because the caller's
 * exact column (after a `key: ` prefix, say) is not known here.
 *
 * **Gotchas**
 *
 * Only breaks where a break is safe. When no safe break point exists before the
 * width limit, the line overflows unwrapped rather than corrupting the value —
 * width folding is a best-effort presentation concern, never a correctness one.
 * A non-positive `lineWidth` (the default) returns the text unchanged.
 *
 * **Example** (Fold at a safe space)
 *
 * ```ts
 * import { foldScalarLine } from "./fold.ts"
 *
 * console.log(JSON.stringify(foldScalarLine("hello world", "  ", 8, 0))) // "hello\n  world"
 * ```
 *
 * @category formatting
 */
export const foldScalarLine: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Fold at a safe space in a pipe)
   *
   * ```ts
   * import { foldScalarLine } from "./fold.ts"
   * import { pipe } from "effect/Function"
   *
   * console.log(JSON.stringify(pipe("hello world", foldScalarLine("  ", 8, 0)))) // "hello\n  world"
   * ```
   */
  (indent: string, lineWidth: number, indentAtStart: number): (text: string) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Fold at a safe space)
   *
   * ```ts
   * import { foldScalarLine } from "./fold.ts"
   *
   * console.log(JSON.stringify(foldScalarLine("hello world", "  ", 8, 0))) // "hello\n  world"
   * ```
   */
  (text: string, indent: string, lineWidth: number, indentAtStart: number): string
} = dual(4, (text: string, indent: string, lineWidth: number, indentAtStart: number): string => {
  if (lineWidth <= 0) return text
  const folds = findFoldPoints(text, lineWidth, indentAtStart, indent.length)
  return A.isReadonlyArrayEmpty(folds) ? text : applyFolds(text, folds, indent)
})

const isBlankOrEnd = (ch: string | undefined): boolean => P.isUndefined(ch) || ch === " " || ch === "\t"

const isSafeSplit: {
  (text: string, i: number): boolean
  (i: number): (text: string) => boolean
} = dual(
  2,
  (text: string, i: number): boolean =>
    text[i] === " " && text[i - 1] !== "\n" && !isBlankOrEnd(text[i - 1]) && !isBlankOrEnd(text[i + 1])
)

const findFoldPoints: {
  (text: string, lineWidth: number, indentAtStart: number, indentLength: number): number[]
  (lineWidth: number, indentAtStart: number, indentLength: number): (text: string) => number[]
} = dual(4, (text: string, lineWidth: number, indentAtStart: number, indentLength: number): number[] => {
  const continuationWidthEvenPastIndentAtLeastOne = Math.max(1, lineWidth - indentLength)
  let foldOnceIndexReaches = Math.max(1, lineWidth - indentAtStart)
  const folds: number[] = []
  let splitCandidateOnThisPhysicalLine: number | undefined
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\n") {
      splitCandidateOnThisPhysicalLine = undefined
      foldOnceIndexReaches = i + 1 + lineWidth
      continue
    }
    if (isSafeSplit(text, i)) splitCandidateOnThisPhysicalLine = i
    if (i >= foldOnceIndexReaches && P.isNotUndefined(splitCandidateOnThisPhysicalLine)) {
      folds.push(splitCandidateOnThisPhysicalLine)
      foldOnceIndexReaches = splitCandidateOnThisPhysicalLine + continuationWidthEvenPastIndentAtLeastOne
      splitCandidateOnThisPhysicalLine = undefined
    }
  }
  return folds
})

const applyFolds: {
  (text: string, folds: ReadonlyArray<number>, indent: string): string
  (folds: ReadonlyArray<number>, indent: string): (text: string) => string
} = dual(3, (text: string, folds: ReadonlyArray<number>, indent: string): string => {
  let result = Str.slice(0, folds[0])(text)
  for (const [fold, sliceEnd] of A.zip(folds, A.append(A.drop(folds, 1), text.length))) {
    result += `\n${indent}${Str.slice(fold + 1, sliceEnd)(text)}`
  }
  return result
})

/**
 * Applies value-preserving width folding according to a rendered scalar's style.
 *
 * **Details**
 *
 * Apply {@link foldScalarLine} to an already-rendered scalar according to its
 * style, inferred from the leading character:
 *
 * - `|` block-literal — returned unchanged; literal blocks preserve bytes by
 *   definition and must never be folded.
 * - `>` block-folded — each base-indent body content line is folded; blank
 *   lines and more-indented lines (which the reader treats as literal breaks)
 *   are left untouched.
 * - `"` double-quoted — the inner content is folded; breaking only at content
 *   spaces means no `\`-escaped continuations are needed.
 * - `'` single-quoted — returned unchanged (out of scope for width folding).
 * - otherwise plain — folded directly.
 *
 * `indent` is one indentation level (the continuation prefix); `lineWidth` is
 * the target column. A non-positive `lineWidth` returns the text unchanged.
 *
 * **Example** (Keep literal block bytes)
 *
 * ```ts
 * import { foldRenderedScalar } from "./fold.ts"
 *
 * console.log(JSON.stringify(foldRenderedScalar("|-\n  hello world", "  ", 8))) // "|-\n  hello world"
 * ```
 *
 * @category formatting
 */
export const foldRenderedScalar: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Keep literal block bytes in a pipe)
   *
   * ```ts
   * import { foldRenderedScalar } from "./fold.ts"
   * import { pipe } from "effect/Function"
   *
   * console.log(JSON.stringify(pipe("|-\n  hello world", foldRenderedScalar("  ", 8)))) // "|-\n  hello world"
   * ```
   */
  (indent: string, lineWidth: number): (rendered: string) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Keep literal block bytes)
   *
   * ```ts
   * import { foldRenderedScalar } from "./fold.ts"
   *
   * console.log(JSON.stringify(foldRenderedScalar("|-\n  hello world", "  ", 8))) // "|-\n  hello world"
   * ```
   */
  (rendered: string, indent: string, lineWidth: number): string
} = dual(3, (rendered: string, indent: string, lineWidth: number): string => {
  if (lineWidth <= 0 || Str.isEmpty(rendered)) return rendered
  const first = rendered[0]
  if (first === "|" || first === "'") return rendered
  if (first === ">") return foldBlockFoldedBody(rendered, indent, lineWidth)
  if (first === '"') {
    const inner = Str.slice(1, -1)(rendered)
    const firstLineStartsPastOpeningQuote = indent.length + 1
    return `"${foldScalarLine(inner, indent, lineWidth, firstLineStartsPastOpeningQuote)}"`
  }
  return foldScalarLine(rendered, indent, lineWidth, indent.length)
})

const isBaseIndentContentLine: {
  (line: string, indent: string): boolean
  (indent: string): (line: string) => boolean
} = dual(
  2,
  (line: string, indent: string): boolean =>
    line.length > indent.length &&
    Str.startsWith(indent)(line) &&
    line[indent.length] !== " " &&
    line[indent.length] !== "\t"
)

const foldBlockFoldedBody: {
  (rendered: string, indent: string, lineWidth: number): string
  (indent: string, lineWidth: number): (rendered: string) => string
} = dual(3, (rendered: string, indent: string, lineWidth: number): string => {
  const lines = Str.split("\n")(rendered)
  const body = A.map(A.drop(lines, 1), (line) =>
    isBaseIndentContentLine(line, indent)
      ? indent + foldScalarLine(Str.slice(indent.length)(line), indent, lineWidth, indent.length)
      : line
  )
  return A.join([...A.take(lines, 1), ...body], "\n")
})

/**
 * C0 control characters (except TAB) that must be escaped in double-quoted scalars.
 *
 * **Example** (Distinguish controls from tabs)
 *
 * ```ts
 * import { isControlChar } from "./fold.ts"
 *
 * console.log(isControlChar(0x00)) // true
 * console.log(isControlChar(0x09)) // false
 * ```
 *
 * @category predicates
 */
export function isControlChar(code: number): boolean {
  return (
    Num.between(code, { minimum: 0x00, maximum: 0x08 }) ||
    code === 0x0b ||
    code === 0x0c ||
    Num.between(code, { minimum: 0x0e, maximum: 0x1f })
  )
}

/**
 * Returns true when the value has whitespace immediately before a newline AND
 * the value contains a non-trailing newline. Equivalent to the regex pair
 * `/[\t ]\n/.test(s) && s.replace(/\n+$/, "").includes("\n")` but uses linear
 * imperative scans to avoid polynomial-time regex behaviour on adversarial
 * inputs containing many trailing newlines.
 *
 * **Example** (Detect interior trailing spaces)
 *
 * ```ts
 * import { hasInteriorTrailingWhitespace } from "./fold.ts"
 *
 * console.log(hasInteriorTrailingWhitespace("a \nb")) // true
 * console.log(hasInteriorTrailingWhitespace("a \n")) // false
 * ```
 *
 * @category predicates
 */
export function hasInteriorTrailingWhitespace(s: string): boolean {
  if (!hasWhitespaceBeforeNewline(s)) return false
  return O.match(Str.indexOf("\n")(s), {
    onNone: () => false,
    onSome: (firstNewline) => firstNewline < trailingNewlinesStart(s)
  })
}

function hasWhitespaceBeforeNewline(s: string): boolean {
  for (let i = 1; i < s.length; i++) {
    if (s[i] === "\n" && isSpaceOrTabCode(Str.slice(i - 1, i)(s))) return true
  }
  return false
}

const isSpaceOrTabCode = (ch: string): boolean => ch === " " || ch === "\t"

function trailingNewlinesStart(s: string): number {
  let start = s.length
  while (start > 0 && s[start - 1] === "\n") start--
  return start
}

/**
 * Returns true when the value contains a newline followed by one or more
 * spaces and then a tab — mixed leading whitespace on a continuation line
 * that block style cannot represent unambiguously.
 *
 * **Example** (Detect mixed continuation indentation)
 *
 * ```ts
 * import { hasNewlineSpacesTab } from "./fold.ts"
 *
 * console.log(hasNewlineSpacesTab("a\n \tb")) // true
 * console.log(hasNewlineSpacesTab("a\n\tb")) // false
 * ```
 *
 * @category predicates
 */
export function hasNewlineSpacesTab(s: string): boolean {
  for (let i = 0; i < s.length - 2; i++) {
    if (s[i] === "\n" && isSpacesThenTab(s, i + 1)) return true
  }
  return false
}

const isSpacesThenTab: {
  (s: string, from: number): boolean
  (from: number): (s: string) => boolean
} = dual(2, (s: string, from: number): boolean => {
  let j = from
  while (j < s.length && s[j] === " ") j++
  return j > from && j < s.length && s[j] === "\t"
})

/**
 * Renders a multi-line value as a single-quoted scalar with proper fold encoding.
 *
 * **Details**
 *
 * Single-quoted scalars use line folding rules (YAML 1.2 §7.4): bare newlines
 * between non-empty lines fold to a space; empty lines preserve as literal
 * newlines. To round-trip a value with N consecutive literal newlines, the
 * source needs N+1 consecutive source newlines (i.e., one extra to account
 * for the bare newline that would otherwise fold to a space).
 *
 * Continuation lines are prefixed with the given indent. Whitespace adjacent
 * to an interior line break cannot survive flow folding; those values must
 * use escaped double quotes instead.
 *
 * **Gotchas**
 *
 * Returns `None` if the content cannot safely be represented as single-quoted
 * (carriage returns, non-tab control characters, or folding whitespace).
 *
 * **Example** (Encode a literal newline in single quotes)
 *
 * ```ts
 * import { renderSingleQuotedMultiline } from "./fold.ts"
 * import * as O from "effect/Option"
 *
 * console.log(JSON.stringify(O.getOrNull(renderSingleQuotedMultiline("a\nb", "  ")))) // "'a\n\n  b'"
 * ```
 *
 * @category formatting
 */
export const renderSingleQuotedMultiline: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Encode a literal newline in single quotes in a pipe)
   *
   * ```ts
   * import { renderSingleQuotedMultiline } from "./fold.ts"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   *
   * console.log(JSON.stringify(O.getOrNull(pipe("a\nb", renderSingleQuotedMultiline("  "))))) // "'a\n\n  b'"
   * ```
   */
  (indent: string): (s: string) => O.Option<string>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Encode a literal newline in single quotes)
   *
   * ```ts
   * import { renderSingleQuotedMultiline } from "./fold.ts"
   * import * as O from "effect/Option"
   *
   * console.log(JSON.stringify(O.getOrNull(renderSingleQuotedMultiline("a\nb", "  ")))) // "'a\n\n  b'"
   * ```
   */
  (s: string, indent: string): O.Option<string>
} = dual(2, (s: string, indent: string): O.Option<string> =>
  O.map(singleQuotedMultilineSource(s), formatSingleQuotedMultiline(indent))
)

/**
 * The value itself when it can be written single-quoted across lines, or `None`
 * when it holds a carriage return, a non-tab control character or folding
 * whitespace.
 *
 * **Example** (Refuse a carriage return)
 *
 * ```ts
 * import { singleQuotedMultilineSource } from "./fold.ts"
 * import * as O from "effect/Option"
 *
 * console.log(O.isNone(singleQuotedMultilineSource("a\rb"))) // true
 * ```
 *
 * @category formatting
 */
export const singleQuotedMultilineSource = (s: string): O.Option<string> =>
  hasSingleQuoteUnsafeChar(s) || hasInteriorTrailingWhitespace(s) || /\n[ \t]/.test(s) ? O.none() : O.some(s)

/**
 * Writes a value {@link singleQuotedMultilineSource} accepted as a
 * single-quoted scalar, each line break doubled and each continuation line
 * indented.
 *
 * **Example** (Write a two-line value)
 *
 * ```ts
 * import { formatSingleQuotedMultiline } from "./fold.ts"
 *
 * console.log(JSON.stringify(formatSingleQuotedMultiline("a\nb", "  "))) // "'a\n\n  b'"
 * ```
 *
 * @category formatting
 */
export const formatSingleQuotedMultiline: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Write a two-line value in a pipe)
   *
   * ```ts
   * import { formatSingleQuotedMultiline } from "./fold.ts"
   * import { pipe } from "effect/Function"
   *
   * console.log(JSON.stringify(pipe("a\nb", formatSingleQuotedMultiline("  ")))) // "'a\n\n  b'"
   * ```
   */
  (indent: string): (s: string) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Write a two-line value)
   *
   * ```ts
   * import { formatSingleQuotedMultiline } from "./fold.ts"
   *
   * console.log(JSON.stringify(formatSingleQuotedMultiline("a\nb", "  "))) // "'a\n\n  b'"
   * ```
   */
  (s: string, indent: string): string
} = dual(2, (s: string, indent: string): string => {
  const escaped = Str.replace(/'/g, "''")(s)
  const result = replaceWith(
    escaped,
    /\n+/g,
    (run: string, ...args: ReadonlyArray<unknown>) =>
      Str.repeat(run.length + 1)("\n") + (Number(args[0]) + run.length < escaped.length ? indent : "")
  )
  return `'${result}'`
})

const nonTabC0Control = /[\x00-\x08\x0b\x0c\x0e-\x1f]/

function hasSingleQuoteUnsafeChar(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const ch = Str.slice(i, i + 1)(s)
    if (ch === "\r" || nonTabC0Control.test(ch)) return true
  }
  return false
}

// decision: block-scalar-header-emission
const fidelityIndentIndicator: {
  (explicitIndent: number | undefined, indent: string): string
  (indent: string): (explicitIndent: number | undefined) => string
} = dual(2, (explicitIndent: number | undefined, indent: string): string =>
  P.isNotUndefined(explicitIndent) && explicitIndent === indent.length ? String(explicitIndent) : ""
)

const indicatorOutOfRange: {
  (indicator: string, indent: string): boolean
  (indent: string): (indicator: string) => boolean
} = dual(
  2,
  (indicator: string, indent: string): boolean =>
    Str.isNonEmpty(indicator) && !Num.between(indent.length, { minimum: 1, maximum: 9 })
)

/**
 * How a folded block scalar is laid out: its body indent, and the chomping and indentation indicator its source
 * spelled, when it kept them.
 *
 * @category models
 */
export interface BlockFoldedLayout {
  readonly indent: string
  readonly explicitChomp?: "strip" | "clip" | "keep" | undefined
  readonly explicitIndent?: number | undefined
}

/**
 * How a literal block scalar is laid out: a folded layout, the position of its parent, and whether a `keep` chomp
 * from the source is kept.
 *
 * @category models
 */
export interface BlockLiteralLayout extends BlockFoldedLayout {
  readonly parentPosition?: "BlockMapValue" | "BlockSeqItem" | undefined
  readonly preserveKeep?: boolean | undefined
}

/**
 * Renders a string scalar using block literal style (pipe `|`).
 *
 * **Details**
 *
 * - `explicitChomp`: Original chomp indicator from the AST, when known.
 * - `preserveKeep`: Re-emit a REDUNDANT explicit `+` (a keep header whose
 * - `explicitIndent`: Explicit indentation-indicator digit from the AST,
 *
 * **Gotchas**
 *
 * Returns `None` when preserving indentation would require an indicator outside
 * YAML's single-digit range 1–9. Callers must use escaped double quotes.
 *
 * **Example** (Strip absent trailing newlines)
 *
 * ```ts
 * import { renderBlockLiteral } from "./fold.ts"
 * import * as O from "effect/Option"
 *
 * console.log(JSON.stringify(O.getOrNull(renderBlockLiteral("hello", { indent: "  " })))) // "|-\n  hello"
 * ```
 * `keep` (`+`) and `strip` (`-`) preserve trailing-newline semantics that
 * cannot be inferred from the resolved value alone.
 * value ends in exactly one newline, where clip would read identically) —
 * fidelity-path header preservation; canonical mode passes false.
 * re-emitted only when it matches the rendered indent (fidelity path).
 * @category formatting
 */
export const renderBlockLiteral: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Strip absent trailing newlines in a pipe)
   *
   * ```ts
   * import { renderBlockLiteral } from "./fold.ts"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   *
   * console.log(JSON.stringify(O.getOrNull(pipe("hello", renderBlockLiteral({ indent: "  " }))))) // "|-\n  hello"
   * ```
   */
  (layout: BlockLiteralLayout): (s: string) => O.Option<string>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Strip absent trailing newlines)
   *
   * ```ts
   * import { renderBlockLiteral } from "./fold.ts"
   * import * as O from "effect/Option"
   *
   * console.log(JSON.stringify(O.getOrNull(renderBlockLiteral("hello", { indent: "  " })))) // "|-\n  hello"
   * ```
   */
  (s: string, layout: BlockLiteralLayout): O.Option<string>
} = dual(2, (s: string, layout: BlockLiteralLayout): O.Option<string> =>
  O.map(blockLiteralHeader(s, layout), formatBlockLiteral(s, layout.indent))
)

/**
 * The header of a block literal (`|`, its indentation indicator and its
 * chomping indicator), or `None` when the indicator would fall outside 1–9.
 *
 * **Example** (Read a stripped header)
 *
 * ```ts
 * import { blockLiteralHeader } from "./fold.ts"
 * import * as O from "effect/Option"
 *
 * console.log(O.getOrThrow(blockLiteralHeader("hello", { indent: "  " }))) // |-
 * ```
 *
 * @category formatting
 */
export const blockLiteralHeader: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Read a stripped header in a pipe)
   *
   * ```ts
   * import { blockLiteralHeader } from "./fold.ts"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   *
   * console.log(O.getOrThrow(pipe("hello", blockLiteralHeader({ indent: "  " })))) // |-
   * ```
   */
  (layout: BlockLiteralLayout): (s: string) => O.Option<string>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Read a stripped header)
   *
   * ```ts
   * import { blockLiteralHeader } from "./fold.ts"
   * import * as O from "effect/Option"
   *
   * console.log(O.getOrThrow(blockLiteralHeader("hello", { indent: "  " }))) // |-
   * ```
   */
  (s: string, layout: BlockLiteralLayout): O.Option<string>
} = dual(
  2,
  (
    s: string,
    { indent, explicitChomp, parentPosition, preserveKeep, explicitIndent }: BlockLiteralLayout
  ): O.Option<string> => {
    // decision: block-scalar-header-emission
    const chomp = blockChomp(s, preserveKeep === true && explicitChomp === "keep")
    const lines = bodyLinesWithoutFinalBreakLine(s)
    const indentIndicator = literalIndentIndicator(lines, chomp, parentPosition, indent, explicitIndent)
    return indicatorOutOfRange(indentIndicator, indent) ? O.none() : O.some(`|${indentIndicator}${chomp}`)
  }
)

/**
 * Writes a block literal under a header {@link blockLiteralHeader} gave:
 * each line of the value indented below it.
 *
 * **Example** (Write a literal body)
 *
 * ```ts
 * import { formatBlockLiteral } from "./fold.ts"
 *
 * console.log(JSON.stringify(formatBlockLiteral("|-", "hello", "  "))) // "|-\n  hello"
 * ```
 *
 * @category formatting
 */
export const formatBlockLiteral: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Write a literal body in a pipe)
   *
   * ```ts
   * import { formatBlockLiteral } from "./fold.ts"
   * import { pipe } from "effect/Function"
   *
   * console.log(JSON.stringify(pipe("|-", formatBlockLiteral("hello", "  ")))) // "|-\n  hello"
   * ```
   */
  (s: string, indent: string): (header: string) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Write a literal body)
   *
   * ```ts
   * import { formatBlockLiteral } from "./fold.ts"
   *
   * console.log(JSON.stringify(formatBlockLiteral("|-", "hello", "  "))) // "|-\n  hello"
   * ```
   */
  (header: string, s: string, indent: string): string
} = dual(
  3,
  (header: string, s: string, indent: string): string =>
    `${header}\n${pipe(
      bodyLinesWithoutFinalBreakLine(s),
      A.map((l) => (Str.isEmpty(l) ? "" : `${indent}${l}`)),
      A.join("\n")
    )}`
)

const blockChomp: {
  (s: string, explicitKeep: boolean): string
  (explicitKeep: boolean): (s: string) => string
} = dual(2, (s: string, explicitKeep: boolean): string => {
  if (Str.endsWith("\n\n")(s) || (Str.isNonEmpty(s) && /^\n+$/.test(s))) return "+"
  if (!Str.endsWith("\n")(s)) return "-"
  return explicitKeep ? "+" : ""
})

function bodyLinesWithoutFinalBreakLine(s: string): string[] {
  const lines = Str.split("\n")(s)
  if (Str.endsWith("\n")(s)) lines.pop()
  return lines
}

const isEmptyLine = (l: string): boolean => Str.isEmpty(l)
const startsWithSpace = (l: string): boolean => Str.startsWith(" ")(l)

const literalIndentIndicator: {
  (
    lines: ReadonlyArray<string>,
    chomp: string,
    parentPosition: "BlockMapValue" | "BlockSeqItem" | undefined,
    indent: string,
    explicitIndent: number | undefined
  ): string
  (
    chomp: string,
    parentPosition: "BlockMapValue" | "BlockSeqItem" | undefined,
    indent: string,
    explicitIndent: number | undefined
  ): (lines: ReadonlyArray<string>) => string
} = dual(
  5,
  (
    lines: ReadonlyArray<string>,
    chomp: string,
    parentPosition: "BlockMapValue" | "BlockSeqItem" | undefined,
    indent: string,
    explicitIndent: number | undefined
  ): string => {
    const needsIndicator =
      needsLeadingIndentIndicator(lines, 1) ||
      (chomp === "+" && parentPosition === "BlockMapValue" && Str.isNonEmpty(indent) && A.every(lines, isEmptyLine))
    return needsIndicator ? String(indent.length) : fidelityIndentIndicator(explicitIndent, indent)
  }
)

const needsLeadingIndentIndicator: {
  (lines: ReadonlyArray<string>, leadingBlanks: number): boolean
  (leadingBlanks: number): (lines: ReadonlyArray<string>) => boolean
} = dual(2, (lines: ReadonlyArray<string>, leadingBlanks: number): boolean => {
  const firstContent = A.findFirst(lines, (l) => Str.isNonEmpty(l))
  if (O.exists(firstContent, startsWithSpace)) return true
  return O.isSome(firstContent) && lines.length >= leadingBlanks && A.every(A.take(lines, leadingBlanks), isEmptyLine)
})

/**
 * Renders a string scalar using block folded style (greater-than `>`).
 *
 * **Details**
 *
 * In folded block scalars, a single newline between content lines is folded
 * into a space by the reader. To preserve a literal newline in the value,
 * the output must contain an empty line (double newline). Each empty line
 * in the value already produces the correct number of blank lines.
 *
 * **Gotchas**
 *
 * Returns `None` when preserving indentation would require an indicator outside
 * YAML's single-digit range 1–9. Callers must use escaped double quotes.
 *
 * **Example** (Preserve a newline in folded output)
 *
 * ```ts
 * import { renderBlockFolded } from "./fold.ts"
 * import * as O from "effect/Option"
 *
 * console.log(JSON.stringify(O.getOrNull(renderBlockFolded("a\nb", { indent: "  " })))) // ">-\n  a\n\n  b"
 * ```
 *
 * @category formatting
 */
export const renderBlockFolded: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Preserve a newline in folded output in a pipe)
   *
   * ```ts
   * import { renderBlockFolded } from "./fold.ts"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   *
   * console.log(JSON.stringify(O.getOrNull(pipe("a\nb", renderBlockFolded({ indent: "  " }))))) // ">-\n  a\n\n  b"
   * ```
   */
  (layout: BlockFoldedLayout): (s: string) => O.Option<string>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Preserve a newline in folded output)
   *
   * ```ts
   * import { renderBlockFolded } from "./fold.ts"
   * import * as O from "effect/Option"
   *
   * console.log(JSON.stringify(O.getOrNull(renderBlockFolded("a\nb", { indent: "  " })))) // ">-\n  a\n\n  b"
   * ```
   */
  (s: string, layout: BlockFoldedLayout): O.Option<string>
} = dual(2, (s: string, layout: BlockFoldedLayout): O.Option<string> =>
  O.map(blockFoldedHeader(s, layout), formatBlockFolded(s, layout.indent))
)

/**
 * The header of a folded block (`>`, its indentation indicator and its
 * chomping indicator), or `None` when the indicator would fall outside 1–9.
 *
 * **Example** (Read a stripped header)
 *
 * ```ts
 * import { blockFoldedHeader } from "./fold.ts"
 * import * as O from "effect/Option"
 *
 * console.log(O.getOrThrow(blockFoldedHeader("a", { indent: "  " }))) // >-
 * ```
 *
 * @category formatting
 */
export const blockFoldedHeader: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Read a stripped header in a pipe)
   *
   * ```ts
   * import { blockFoldedHeader } from "./fold.ts"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   *
   * console.log(O.getOrThrow(pipe("a", blockFoldedHeader({ indent: "  " })))) // >-
   * ```
   */
  (layout: BlockFoldedLayout): (s: string) => O.Option<string>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Read a stripped header)
   *
   * ```ts
   * import { blockFoldedHeader } from "./fold.ts"
   * import * as O from "effect/Option"
   *
   * console.log(O.getOrThrow(blockFoldedHeader("a", { indent: "  " }))) // >-
   * ```
   */
  (s: string, layout: BlockFoldedLayout): O.Option<string>
} = dual(2, (s: string, { indent, explicitChomp, explicitIndent }: BlockFoldedLayout): O.Option<string> => {
  // decision: block-scalar-header-emission
  const chomp = blockChomp(s, explicitChomp === "keep")
  const indentIndicator = needsLeadingIndentIndicator(bodyLinesWithoutFinalBreakLine(s), 2)
    ? String(indent.length)
    : fidelityIndentIndicator(explicitIndent, indent)
  return indicatorOutOfRange(indentIndicator, indent) ? O.none() : O.some(`>${indentIndicator}${chomp}`)
})

/**
 * Writes a folded block under the header {@link blockFoldedHeader} gave: the
 * value's lines folded and indented below it.
 *
 * **Example** (Write a folded body)
 *
 * ```ts
 * import { formatBlockFolded } from "./fold.ts"
 *
 * console.log(JSON.stringify(formatBlockFolded(">-", "a\nb", "  "))) // ">-\n  a\n\n  b"
 * ```
 *
 * @category formatting
 */
export const formatBlockFolded: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Write a folded body in a pipe)
   *
   * ```ts
   * import { formatBlockFolded } from "./fold.ts"
   * import { pipe } from "effect/Function"
   *
   * console.log(JSON.stringify(pipe(">-", formatBlockFolded("a\nb", "  ")))) // ">-\n  a\n\n  b"
   * ```
   */
  (s: string, indent: string): (header: string) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Write a folded body)
   *
   * ```ts
   * import { formatBlockFolded } from "./fold.ts"
   *
   * console.log(JSON.stringify(formatBlockFolded(">-", "a\nb", "  "))) // ">-\n  a\n\n  b"
   * ```
   */
  (header: string, s: string, indent: string): string
} = dual(
  3,
  (header: string, s: string, indent: string): string =>
    `${header}\n${A.join(foldedOutputLines(bodyLinesWithoutFinalBreakLine(s), indent), "\n")}`
)

// decision: block-scalar-header-emission
const foldedOutputLines: {
  (valueLines: ReadonlyArray<string>, indent: string): string[]
  (indent: string): (valueLines: ReadonlyArray<string>) => string[]
} = dual(2, (valueLines: ReadonlyArray<string>, indent: string): string[] => {
  const outputLines: string[] = []
  let prevContentNormal = false
  for (const line of valueLines) {
    if (Str.isEmpty(line)) {
      outputLines.push("")
      continue
    }
    const isMoreIndented = Str.startsWith(" ")(line) || Str.startsWith("\t")(line)
    if (prevContentNormal && !isMoreIndented) outputLines.push("")
    outputLines.push(`${indent}${line}`)
    prevContentNormal = !isMoreIndented
  }
  return outputLines
})
