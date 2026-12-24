/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * `scanDelims` and `handleDelim`: the opening half of the emphasis algorithm.
 * The closing half — `processEmphasis`, which walks the delimiter stack and
 * builds the nodes — lives on the parser (`inlineParser.ts`), because a link
 * closing runs it too, over its own span of the stack.
 *
 * Upstream's smart-punctuation arms (`'` and `"` becoming curly quotes) are
 * deliberately not ported: the `smart` option is not offered, so those
 * two characters never reach the delimiter stack at all.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { EmphasisChar } from "../../MarkdownNode.ts"
import { $I } from "../identity.ts"
import type { InlineNode } from "../inlineNode.ts"
import type { InlineScanner } from "../inlineTypes.ts"
import { Delimiter, InlineConstruct } from "../inlineTypes.ts"
import { unitAt } from "../patterns.ts"

const C_ASTERISK = "*"
const C_UNDERSCORE = "_"

// The spec's punctuation class: ASCII punctuation plus the Unicode P and S
// categories.
const rePunctuation = /^[!"#$%&'()*+,\-./:;<=>?@[\]\\^_`{|}~\p{P}\p{S}]/u
const reUnicodeWhitespaceChar = /^\s/
// Surrogate halves, tested one UTF-16 unit at a time (no `u` flag).
const reHighSurrogate = /^[\uD800-\uDBFF]$/
const reLowSurrogate = /^[\uDC00-\uDFFF]$/

/**
 * The length and flanking capabilities shared by emphasis and strikethrough.
 *
 * @see {@link DelimiterRun.Encoded} for fields such as `canClose` and `canOpen`
 * @category models
 
 */
export class DelimiterRun extends S.Opaque<DelimiterRun, { readonly brand: unique symbol }>()(
  S.Struct({
    numdelims: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({
        description: "Positive integer length of the delimiter run in UTF-16 code units."
      })
    ),
    canOpen: S.Boolean.pipe(S.annotateKey({ description: "Whether the run satisfies the opening flanking rule." })),
    canClose: S.Boolean.pipe(S.annotateKey({ description: "Whether the run satisfies the closing flanking rule." }))
  }).pipe(
    $I.annotate("DelimiterRun", {
      description: "The length and flanking capabilities shared by emphasis and strikethrough."
    })
  )
) {}

export declare namespace DelimiterRun {
  /**
   * The plain encoded fields of {@link DelimiterRun}.
   *
   * @see {@link DelimiterRun} for the schema that checks fields such as `canClose` and `canOpen`
   * @category models
   */
  export interface Encoded {
    readonly canClose: boolean
    readonly canOpen: boolean
    readonly numdelims: number
  }
}

/**
 * The code point that ends just before `index`, or `"\n"` at the start of the
 * subject — the spec treats the start of a line as whitespace.
 */
const charBefore = (args: { readonly subject: string; readonly index: number }): string => {
  if (args.index === 0) {
    return "\n"
  }
  const unit = unitAt(args.subject, args.index - 1)
  return args.index > 1 && reLowSurrogate.test(unit) && reHighSurrogate.test(unitAt(args.subject, args.index - 2))
    ? Str.slice(args.index - 2, args.index)(args.subject)
    : unit
}

/**
 * The code point that starts at `index`, or `"\n"` at the end of the subject
 * — the end of a line is whitespace too.
 */
const charAfter = (args: { readonly subject: string; readonly index: number }): string => {
  const unit = unitAt(args.subject, args.index)
  if (Str.isEmpty(unit)) {
    return "\n"
  }
  return reHighSurrogate.test(unit) && reLowSurrogate.test(unitAt(args.subject, args.index + 1))
    ? Str.slice(args.index, args.index + 2)(args.subject)
    : unit
}

/** How many `cc` units run from `start`. */
const runLength = (args: { readonly subject: string; readonly start: number; readonly cc: string }): number => {
  let length = 0
  while (unitAt(args.subject, args.start + length) === args.cc) {
    length += 1
  }
  return length
}

/** The spec's left- and right-flanking tests for a run between `before` and `after`. */
const flankingOf = (args: { readonly before: string; readonly after: string }) => {
  const afterIsWhitespace = reUnicodeWhitespaceChar.test(args.after)
  const afterIsPunctuation = rePunctuation.test(args.after)
  const beforeIsWhitespace = reUnicodeWhitespaceChar.test(args.before)
  const beforeIsPunctuation = rePunctuation.test(args.before)
  return {
    left: !afterIsWhitespace && (!afterIsPunctuation || beforeIsWhitespace || beforeIsPunctuation),
    right: !beforeIsWhitespace && (!beforeIsPunctuation || afterIsWhitespace || afterIsPunctuation),
    beforeIsPunctuation,
    afterIsPunctuation
  }
}

/** Whether a run of `cc` with these flanks can open and close. */
const capabilitiesOf = (args: {
  readonly cc: string
  readonly flanks: ReturnType<typeof flankingOf>
}): { readonly canOpen: boolean; readonly canClose: boolean } => {
  if (args.cc !== C_UNDERSCORE) {
    return { canOpen: args.flanks.left, canClose: args.flanks.right }
  }
  // `_` is stricter than `*`: intraword emphasis is not allowed.
  return {
    canOpen: args.flanks.left && (!args.flanks.right || args.flanks.beforeIsPunctuation),
    canClose: args.flanks.right && (!args.flanks.left || args.flanks.afterIsPunctuation)
  }
}

/**
 * Measure the delimiter run at the cursor and decide whether it can open or
 * close emphasis, per the spec's left- and right-flanking rules. Leaves the
 * cursor where it found it.
 *
 * **Details**
 *
 * The `_` arm is the only character-specific rule here, so `~` (which follows
 * `*`'s rules) reuses this as it stands.
 *
 * @category getters
 */
export const scanDelims: {
  /**
   * Data-first: measure the delimiter run of `cc` at `scanner`'s cursor.
   *
   * **Example** (Scan an asterisk run directly)
   *
   * ```ts
   * import type { InlineScanner } from "../inlineTypes.ts"
   * import { scanDelims } from "./emphasis.ts"
   *
   * const scan = (scanner: InlineScanner) => scanDelims(scanner, "*")
   * void scan
   * ```
   */
  (scanner: InlineScanner, cc: string): O.Option<DelimiterRun>
  /**
   * Data-last: bind the delimiter character for a pipe over a scanner.
   *
   * **Example** (Pipe a scanner into scanDelims)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import type { InlineScanner } from "../inlineTypes.ts"
   * import { scanDelims } from "./emphasis.ts"
   *
   * const scan = (scanner: InlineScanner) => pipe(scanner, scanDelims("*"))
   * void scan
   * ```
   */
  (cc: string): (scanner: InlineScanner) => O.Option<DelimiterRun>
} = dual(2, (scanner: InlineScanner, cc: string): O.Option<DelimiterRun> => {
  const numdelims = runLength({ subject: scanner.subject, start: scanner.pos, cc })
  if (numdelims === 0) {
    return O.none()
  }
  // The scanner counts UTF-16 units; flanking classifies Unicode code points.
  const flanks = flankingOf({
    before: charBefore({ subject: scanner.subject, index: scanner.pos }),
    after: charAfter({ subject: scanner.subject, index: scanner.pos + numdelims })
  })
  return DelimiterRun.makeOption({ numdelims, ...capabilitiesOf({ cc, flanks }) })
})

/**
 * Consume the measured run at the cursor as literal text and, when `admit`
 * accepts it, push it onto the delimiter stack.
 *
 * **Details**
 *
 * The shared half of emphasis's `handleDelim` and strikethrough's `match`:
 * the run becomes a text node either way, because a run that never pairs has
 * to survive as the characters it is.
 *
 * @category programs
 */
export const pushDelimiterRun: {
  /**
   * Data-first: emit the delimiter run on `scanner` and optionally push it onto the stack.
   *
   * **Example** (Push an asterisk run onto the stack)
   *
   * ```ts
   * import type { InlineScanner } from "../inlineTypes.ts"
   * import { DelimiterRun, pushDelimiterRun } from "./emphasis.ts"
   *
   * const run = DelimiterRun.make({ numdelims: 1, canOpen: true, canClose: false })
   * const push = (scanner: InlineScanner) => pushDelimiterRun(scanner, "*", run, true)
   * void push
   * ```
   */
  (scanner: InlineScanner, cc: string, run: DelimiterRun, admit: boolean): InlineNode
  /**
   * Data-last: bind the delimiter run details for a pipe over a scanner.
   *
   * **Example** (Pipe a scanner into pushDelimiterRun)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import type { InlineScanner } from "../inlineTypes.ts"
   * import { DelimiterRun, pushDelimiterRun } from "./emphasis.ts"
   *
   * const run = DelimiterRun.make({ numdelims: 1, canOpen: true, canClose: false })
   * const push = (scanner: InlineScanner) => pipe(scanner, pushDelimiterRun("*", run, true))
   * void push
   * ```
   */
  (cc: string, run: DelimiterRun, admit: boolean): (scanner: InlineScanner) => InlineNode
} = dual(4, (scanner: InlineScanner, cc: string, run: DelimiterRun, admit: boolean): InlineNode => {
  const startpos = scanner.pos
  scanner.pos += run.numdelims
  const node = scanner.appendText(Str.slice(startpos, scanner.pos)(scanner.subject), startpos, scanner.pos)
  if (admit) {
    const delimiter = new Delimiter(cc, node, run.numdelims, run.canOpen, run.canClose, scanner.delimiters)
    if (delimiter.previous !== undefined) {
      delimiter.previous.next = delimiter
    }
    scanner.delimiters = delimiter
  }
  return node
})

const markerCharOf = (cc: string): EmphasisChar => (cc === C_UNDERSCORE ? "_" : "*")

/**
 * Consume a delimiter run as literal text and, when it could open or close
 * emphasis, push it onto the delimiter stack for `processEmphasis` to pair up.
 */
const handleDelim: {
  (scanner: InlineScanner, cc: string): boolean
  (cc: string): (scanner: InlineScanner) => boolean
} = dual(2, (scanner: InlineScanner, cc: string): boolean => {
  // The construct passes the current peek character, so at least one delimiter matches.
  const run = O.getOrThrow(scanDelims(scanner, cc))
  const node = pushDelimiterRun(scanner, cc, run, run.canOpen || run.canClose)
  node.data.markerChar = markerCharOf(cc)
  return true
})

/**
 * Consumes `*` and `_` runs for emphasis and strong emphasis pairing.
 *
 * **Example** (Register both emphasis markers)
 *
 * ```ts
 * import { emphasisConstruct } from "./emphasis.ts"
 *
 * void (emphasisConstruct.triggers)
 * ```
 *
 * @category constants
 */
export const emphasisConstruct = new InlineConstruct("emphasis", [C_ASTERISK, C_UNDERSCORE], (scanner) =>
  handleDelim(scanner, scanner.peek())
)
