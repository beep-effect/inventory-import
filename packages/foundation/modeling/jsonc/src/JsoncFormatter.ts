/**
 * Pure JSONC formatting: compute the minimal set of whitespace edits that
 * bring a document to canonical shape, or apply them in one step.
 *
 * **Details**
 *
 * Kept as its own concept module (rather than folded into the `Jsonc` facade)
 * so the format surface stays symmetric with sibling document codecs. Both
 * statics are pure and total: computing edits never fails.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { thunk0 } from "@beep/utils/thunk"

import type { JsoncFormattingOptionsLike, JsoncRange } from "./JsoncEdit.schema.ts"
import { JsoncEdit, JsoncFormattingOptions } from "./JsoncEdit.schema.ts"
import { accumulation } from "./internal/accumulation.ts"
import { lineSpan } from "./internal/lines.ts"
import type { Scanner } from "./internal/scanner.ts"
import { SyntaxKind, createScanner } from "./internal/scanner.ts"

const isSkipped = S.is(SyntaxKind.pick(["Trivia", "LineBreak"]))
const isCloser = S.is(SyntaxKind.pick(["CloseBrace", "CloseBracket"]))
const isOpener = S.is(SyntaxKind.pick(["OpenBrace", "OpenBracket"]))
const isComment = S.is(SyntaxKind.pick(["LineComment", "BlockComment"]))
const isValueEndNeedingCommaCommentOrEof = S.is(
  SyntaxKind.pick(["Null", "True", "False", "Number", "CloseBrace", "CloseBracket"])
)

/**
 * Formats JSONC text into canonical whitespace, as minimal edits or as a
 * finished string, preserving comments. Pure and total; not instantiable.
 *
 * **Example** (Reflow a compact document)
 *
 * ```ts
 * import { JsoncFormatter } from "@beep/jsonc/JsoncFormatter"
 *
 * JsoncFormatter.formatToString('{"a":1,"b":[1,2]} // keep')
 * // => '{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n} // keep'
 * ```
 *
 * @category services
 */
export abstract class JsoncFormatter {
  /**
   * Compute formatting edits for a JSONC document.
   *
   * **Details**
   *
   * Non-mutating: apply the result with `JsoncEdit.applyAll`. With a `range`,
   * the lines it touches are formatted from the indentation of their first
   * line and only the edits overlapping `range` are returned. The algorithm is
   * `jsonc-parser`'s `format`: empty containers stay compact, a comment on the
   * same line stays there, and the document's own line ending wins over
   * `eol`. Omitted option fields take the {@link JsoncFormattingOptions}
   * defaults.
   *
   * **Example** (Compute edits for a compact object)
   *
   * ```ts
   * import { JsoncFormatter } from "@beep/jsonc/JsoncFormatter"
   * import * as A from "effect/Array"
   *
   * const edits = JsoncFormatter.format('{"a":1}')
   *
   * A.map(edits, (edit) => edit.content) // => ["\n  ", " ", "\n"]
   * ```
   */
  static readonly format: {
    /**
     * Data-first: the text, the range, then the options.
     *
     * **Example** (Format a range)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { JsoncFormattingOptions, JsoncRange } from "@beep/jsonc/JsoncEdit"
     * import { JsoncFormatter } from "@beep/jsonc/JsoncFormatter"
     *
     * A.length(JsoncFormatter.format('{"a":1}', JsoncRange.make({ offset: 0, length: 7 }), JsoncFormattingOptions.make({}))) // => 3
     * ```
     */
    (text: string, range?: JsoncRange, options?: JsoncFormattingOptionsLike): ReadonlyArray<JsoncEdit>
    /**
     * Data-last: the range and options first, for a pipe.
     *
     * **Example** (Format in a pipe)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { pipe } from "effect/Function"
     * import { JsoncFormattingOptions } from "@beep/jsonc/JsoncEdit"
     * import { JsoncFormatter } from "@beep/jsonc/JsoncFormatter"
     *
     * A.length(pipe('{"a":1}', JsoncFormatter.format(undefined, JsoncFormattingOptions.make({})))) // => 3
     * ```
     */
    (range?: JsoncRange, options?: JsoncFormattingOptionsLike): (text: string) => ReadonlyArray<JsoncEdit>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, range?: JsoncRange, options?: JsoncFormattingOptionsLike): ReadonlyArray<JsoncEdit> =>
      O.match(O.fromUndefinedOr(options), {
        onNone: () => formatImpl(text, O.fromUndefinedOr(range), JsoncFormattingOptions.make({})),
        onSome: (given) => formatImpl(text, O.fromUndefinedOr(range), JsoncFormattingOptions.make(given))
      })
  )

  /**
   * Format `text` and apply the resulting edits in one step.
   *
   * **Example** (Format with a final newline)
   *
   * ```ts
   * import { JsoncFormatter } from "@beep/jsonc/JsoncFormatter"
   *
   * JsoncFormatter.formatToString('{"a":1}', undefined, { insertFinalNewline: true }) // => '{\n  "a": 1\n}\n'
   * ```
   */
  static readonly formatToString: {
    /**
     * Data-first: the text, the range, then the options.
     *
     * **Example** (Format a document)
     *
     * ```ts
     * import { JsoncFormattingOptions } from "@beep/jsonc/JsoncEdit"
     * import { JsoncFormatter } from "@beep/jsonc/JsoncFormatter"
     *
     * JsoncFormatter.formatToString("[1]", undefined, JsoncFormattingOptions.make({ tabSize: 4 })) // => "[\n    1\n]"
     * ```
     */
    (text: string, range?: JsoncRange, options?: JsoncFormattingOptionsLike): string
    /**
     * Data-last: the range and options first, for a pipe.
     *
     * **Example** (Format in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { JsoncFormattingOptions } from "@beep/jsonc/JsoncEdit"
     * import { JsoncFormatter } from "@beep/jsonc/JsoncFormatter"
     *
     * pipe("[1]", JsoncFormatter.formatToString(undefined, JsoncFormattingOptions.make({}))) // => "[\n  1\n]"
     * ```
     */
    (range?: JsoncRange, options?: JsoncFormattingOptionsLike): (text: string) => string
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, range?: JsoncRange, options?: JsoncFormattingOptionsLike): string =>
      JsoncEdit.applyAll(text, JsoncFormatter.format(text, range, options))
  )
}

const documentEol: {
  (fallback: string): (text: string) => string
  (text: string, fallback: string): string
} = dual(2, (text: string, fallback: string): string =>
  O.match(Str.match(/\r\n?|\n/)(text), { onNone: () => fallback, onSome: (found) => found[0] })
)

const leadingIndentLevel: {
  (tabSize: number): (text: string) => number
  (text: string, tabSize: number): number
} = dual(2, (text: string, tabSize: number): number => {
  const tabWidthZeroReadAsFour = tabSize === 0 ? 4 : tabSize
  const leading = Str.slice(0, text.length - Str.replace(/^[ \t]+/, "")(text).length)(text)
  const tabs = Str.split(leading, "\t").length - 1
  return Math.floor((leading.length - tabs + tabs * tabWidthZeroReadAsFour) / tabWidthZeroReadAsFour)
})

interface FormatRun {
  readonly edits: Array<JsoncEdit>
  readonly eol: string
  readonly formatTextStart: number
  readonly hasError: MutableRef.MutableRef<boolean>
  readonly indentLevel: MutableRef.MutableRef<number>
  readonly indentUnit: string
  readonly initialIndentLevel: number
  readonly lineBreaks: MutableRef.MutableRef<number>
  readonly options: JsoncFormattingOptions
  readonly ranged: boolean
  readonly rangeEnd: number
  readonly rangeStart: number
  readonly scanner: Scanner
  readonly text: string
}

const makeRun: {
  (range: O.Option<JsoncRange>, options: JsoncFormattingOptions): (text: string) => FormatRun
  (text: string, range: O.Option<JsoncRange>, options: JsoncFormattingOptions): FormatRun
} = dual(3, (text: string, range: O.Option<JsoncRange>, options: JsoncFormattingOptions): FormatRun => {
  const rangeStart = O.match(range, { onNone: thunk0, onSome: (r) => r.offset })
  const rangeEnd = O.match(range, { onNone: () => text.length, onSome: (r) => r.offset + r.length })
  const [formatTextStart, formatTextEnd] = O.isSome(range)
    ? lineSpan(text, rangeStart, rangeEnd)
    : ([0, text.length] as const)
  const formatText = Str.substring(formatTextStart, formatTextEnd)(text)
  return {
    text,
    ranged: O.isSome(range),
    rangeStart,
    rangeEnd,
    formatTextStart,
    initialIndentLevel: O.isSome(range) ? leadingIndentLevel(formatText, options.tabSize) : 0,
    eol: documentEol(text, options.eol),
    indentUnit: options.insertSpaces ? Str.repeat(options.tabSize)(" ") : "\t",
    options,
    scanner: createScanner(formatText, false),
    edits: [],
    hasError: MutableRef.make(false),
    lineBreaks: MutableRef.make(0),
    indentLevel: MutableRef.make(0)
  }
})

const indentOf: {
  (level: number): (run: FormatRun) => string
  (run: FormatRun, level: number): string
} = dual(2, (run: FormatRun, level: number): string => Str.repeat(level)(run.indentUnit))

const newLinesAndIndent = (run: FormatRun): string =>
  (MutableRef.get(run.lineBreaks) > 1 ? Str.repeat(MutableRef.get(run.lineBreaks))(run.eol) : run.eol) +
  indentOf(run, run.initialIndentLevel + MutableRef.get(run.indentLevel))

const scanNext = (run: FormatRun): SyntaxKind => {
  let token = run.scanner.scan()
  MutableRef.set(run.lineBreaks, 0)
  while (isSkipped(token)) {
    if (SyntaxKind.is.LineBreak(token)) {
      MutableRef.set(run.lineBreaks, run.options.keepLines ? MutableRef.get(run.lineBreaks) + 1 : 1)
    }
    token = run.scanner.scan()
  }
  MutableRef.set(run.hasError, SyntaxKind.is.Unknown(token) || run.scanner.getTokenError() !== "None")
  return token
}

const inRange: {
  (start: number, end: number): (run: FormatRun) => boolean
  (run: FormatRun, start: number, end: number): boolean
} = dual(
  3,
  (run: FormatRun, start: number, end: number): boolean => !run.ranged || (start < run.rangeEnd && end > run.rangeStart)
)

const addEdit: {
  (content: string, start: number, end: number): (run: FormatRun) => void
  (run: FormatRun, content: string, start: number, end: number): void
} = dual(4, (run: FormatRun, content: string, start: number, end: number): void => {
  if (!MutableRef.get(run.hasError) && inRange(run, start, end) && Str.substring(start, end)(run.text) !== content) {
    accumulation.append(run.edits, JsoncEdit.make({ offset: start, length: end - start, content }))
  }
})

const tokenStart = (run: FormatRun): number => run.scanner.getTokenOffset() + run.formatTextStart
const tokenEnd = (run: FormatRun): number => tokenStart(run) + run.scanner.getTokenLength()
const keptBreak = (run: FormatRun): boolean => run.options.keepLines && MutableRef.get(run.lineBreaks) > 0

interface Gap {
  readonly contentChosenSoFar: string
  readonly first: SyntaxKind
  readonly needsLineBreak: boolean
  readonly second: SyntaxKind
}

const opensIt = (gap: Gap): boolean =>
  SyntaxKind.is.CloseBrace(gap.second) ? SyntaxKind.is.OpenBrace(gap.first) : SyntaxKind.is.OpenBracket(gap.first)

const closerGap: {
  (gap: Gap): (run: FormatRun) => string
  (run: FormatRun, gap: Gap): string
} = dual(2, (run: FormatRun, gap: Gap): string => {
  const isMatchedEmptyContainer = opensIt(gap)
  if (!isMatchedEmptyContainer) {
    MutableRef.decrement(run.indentLevel)
  }
  if (keptBreak(run) || (!run.options.keepLines && !isMatchedEmptyContainer)) {
    return newLinesAndIndent(run)
  }
  return run.options.keepLines ? " " : gap.contentChosenSoFar
})

const breakOrSpace = (run: FormatRun): string =>
  !run.options.keepLines || MutableRef.get(run.lineBreaks) > 0 ? newLinesAndIndent(run) : " "
const keptBreakOr: {
  (otherwise: () => string): (run: FormatRun) => string
  (run: FormatRun, otherwise: () => string): string
} = dual(2, (run: FormatRun, otherwise: () => string): string =>
  keptBreak(run) ? newLinesAndIndent(run) : otherwise()
)
const spaceUnlessBreak = (gap: Gap): string => (gap.needsLineBreak ? gap.contentChosenSoFar : " ")

const tokenGap: {
  (gap: Gap): (run: FormatRun) => string
  (run: FormatRun, gap: Gap): string
} = dual(2, (run: FormatRun, gap: Gap): string =>
  Match.value(gap.first).pipe(
    Match.when(isOpener, () => {
      MutableRef.increment(run.indentLevel)
      return breakOrSpace(run)
    }),
    Match.when(SyntaxKind.is.Comma, () => breakOrSpace(run)),
    Match.when(SyntaxKind.is.LineComment, () => newLinesAndIndent(run)),
    Match.when(SyntaxKind.is.BlockComment, () =>
      MutableRef.get(run.lineBreaks) > 0 ? newLinesAndIndent(run) : spaceUnlessBreak(gap)
    ),
    Match.when(SyntaxKind.is.Colon, () => keptBreakOr(run, () => spaceUnlessBreak(gap))),
    Match.when(SyntaxKind.is.String, () =>
      keptBreakOr(run, () => (SyntaxKind.is.Colon(gap.second) && !gap.needsLineBreak ? "" : gap.contentChosenSoFar))
    ),
    Match.orElse(() =>
      keptBreakOr(run, () => (isComment(gap.second) && !gap.needsLineBreak ? " " : gap.contentChosenSoFar))
    )
  )
)

const isStructuralError: {
  (gap: Gap): (run: FormatRun) => boolean
  (run: FormatRun, gap: Gap): boolean
} = dual(2, (run: FormatRun, gap: Gap): boolean => {
  if (SyntaxKind.is.Unknown(gap.first)) {
    return true
  }
  const allowed =
    keptBreak(run) ||
    (isComment(gap.second) && !gap.needsLineBreak) ||
    SyntaxKind.is.Comma(gap.second) ||
    SyntaxKind.is.EOF(gap.second)
  return isValueEndNeedingCommaCommentOrEof(gap.first) && !allowed
})

const openGap: {
  (gap: Gap): (run: FormatRun) => string
  (run: FormatRun, gap: Gap): string
} = dual(2, (run: FormatRun, gap: Gap): string => {
  const content = tokenGap(run, gap)
  MutableRef.set(run.hasError, MutableRef.get(run.hasError) || isStructuralError(run, gap))
  return MutableRef.get(run.lineBreaks) > 0 && isComment(gap.second) ? newLinesAndIndent(run) : content
})

const finalGap = (run: FormatRun): string => {
  if (keptBreak(run)) {
    return newLinesAndIndent(run)
  }
  return run.options.insertFinalNewline ? run.eol : ""
}

const sameLineComments: {
  (firstEnd: number): (run: FormatRun) => {
    readonly end: number
    second:
      | "OpenBrace"
      | "CloseBrace"
      | "OpenBracket"
      | "CloseBracket"
      | "Comma"
      | "Colon"
      | "Null"
      | "True"
      | "False"
      | "String"
      | "Number"
      | "LineComment"
      | "BlockComment"
      | "LineBreak"
      | "Trivia"
      | "Unknown"
      | "EOF"
    readonly needsLineBreak: boolean
    readonly contentChosenSoFar: string
  }
  (
    run: FormatRun,
    firstEnd: number
  ): {
    readonly end: number
    second:
      | "OpenBrace"
      | "CloseBrace"
      | "OpenBracket"
      | "CloseBracket"
      | "Comma"
      | "Colon"
      | "Null"
      | "True"
      | "False"
      | "String"
      | "Number"
      | "LineComment"
      | "BlockComment"
      | "LineBreak"
      | "Trivia"
      | "Unknown"
      | "EOF"
    readonly needsLineBreak: boolean
    readonly contentChosenSoFar: string
  }
} = dual(
  2,
  (
    run: FormatRun,
    firstEnd: number
  ): {
    readonly end: number
    second:
      | "OpenBrace"
      | "CloseBrace"
      | "OpenBracket"
      | "CloseBracket"
      | "Comma"
      | "Colon"
      | "Null"
      | "True"
      | "False"
      | "String"
      | "Number"
      | "LineComment"
      | "BlockComment"
      | "LineBreak"
      | "Trivia"
      | "Unknown"
      | "EOF"
    readonly needsLineBreak: boolean
    readonly contentChosenSoFar: string
  } => {
    let end = firstEnd
    let second = scanNext(run)
    let needsLineBreak = false
    let contentChosenSoFar = ""
    while (MutableRef.get(run.lineBreaks) === 0 && isComment(second)) {
      addEdit(run, " ", end, tokenStart(run))
      end = tokenEnd(run)
      needsLineBreak = SyntaxKind.is.LineComment(second)
      contentChosenSoFar = needsLineBreak ? newLinesAndIndent(run) : ""
      second = scanNext(run)
    }
    return { end, second, needsLineBreak, contentChosenSoFar }
  }
)

const formatGapAfterTokenReturningNext: {
  (first: SyntaxKind): (run: FormatRun) => SyntaxKind
  (run: FormatRun, first: SyntaxKind): SyntaxKind
} = dual(2, (run: FormatRun, first: SyntaxKind): SyntaxKind => {
  const { end, second, needsLineBreak, contentChosenSoFar } = sameLineComments(run, tokenEnd(run))
  const gap: Gap = { first, second, needsLineBreak, contentChosenSoFar }
  const content = isCloser(second) ? closerGap(run, gap) : openGap(run, gap)
  addEdit(run, SyntaxKind.is.EOF(second) ? finalGap(run) : content, end, tokenStart(run))
  return second
})

const formatImpl: {
  (text: string, range: O.Option<JsoncRange>, options: JsoncFormattingOptions): ReadonlyArray<JsoncEdit>
  (range: O.Option<JsoncRange>, options: JsoncFormattingOptions): (text: string) => ReadonlyArray<JsoncEdit>
} = dual(3, (text: string, range: O.Option<JsoncRange>, options: JsoncFormattingOptions): ReadonlyArray<JsoncEdit> => {
  const run = makeRun(text, range, options)
  let token = scanNext(run)
  if (keptBreak(run)) {
    addEdit(run, Str.repeat(MutableRef.get(run.lineBreaks))(run.eol), 0, 0)
  }
  if (!SyntaxKind.is.EOF(token)) {
    addEdit(run, indentOf(run, run.initialIndentLevel), run.formatTextStart, tokenStart(run))
  }
  while (!SyntaxKind.is.EOF(token)) {
    token = formatGapAfterTokenReturningNext(run, token)
  }
  return run.edits
})
