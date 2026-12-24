/**
 * Resolving a selector in one text capture, with ambiguity as its own outcome.
 *
 * **Details**
 *
 * `resolve` never returns the first of several matches: a selector that
 * matches more than once is `Ambiguous` with the count, and callers that need
 * the candidates search for them explicitly. Outcomes are values, never
 * errors.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Position, convertPosition } from "./OffsetUnit.ts"
import type { QuoteSelector, RangeSelector, RefinedSelector } from "./Selector.schema.ts"
import { Selector } from "./Selector.schema.ts"
import { isUtf16Boundary } from "./TextAnchor.ts"
import { $I } from "./internal/identity.ts"

/**
 * Unique, Ambiguous or NotFound.
 *
 * **Details**
 *
 * Outcome of resolving a selector in one text capture. `Unique` carries a
 * `Utf16CodeUnit` position and the text it selects; `Ambiguous` carries how
 * many selections matched and fails closed.
 *
 * **Example** (Match on an outcome)
 *
 * ```ts
 * import { Resolution } from "@beep/text/Resolution"
 *
 * const outcome = Resolution.cases.Ambiguous.make({ count: 3 })
 * Resolution.match(outcome, {
 *   Unique: (unique) => unique.quote,
 *   Ambiguous: (ambiguous) => `${ambiguous.count} matches`,
 *   NotFound: () => "none"
 * }) // => "3 matches"
 * ```
 *
 * @see {@link Resolution.Encoded} for the cases tagged `Unique` and `Ambiguous` among others
 * @category models
 */
export const Resolution = S.TaggedUnion({
  Unique: { position: Position, quote: S.NonEmptyString },
  Ambiguous: { count: S.Int.check(S.isGreaterThanOrEqualTo(2)) },
  NotFound: {}
}).pipe($I.annotate("Resolution", { description: "Unique, Ambiguous or NotFound." }))

export type Resolution = typeof Resolution.Type

export declare namespace Resolution {
  /**
   * Wire shape of a {@link Resolution}.
   *
   * @see {@link Resolution} for the schema that checks the cases tagged `Unique` and `Ambiguous` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Unique"
        readonly position: Position.Encoded
        readonly quote: string
      }
    | {
        readonly _tag: "Ambiguous"
        readonly count: number
      }
    | {
        readonly _tag: "NotFound"
      }
}

const notFound: Resolution = Resolution.cases.NotFound.make({})

const ambiguous = (count: number): Resolution => Resolution.cases.Ambiguous.make({ count })

const unique = (span: { readonly sourceText: string; readonly start: number; readonly end: number }): Resolution =>
  Resolution.cases.Unique.make({
    position: Position.make({ unit: "Utf16CodeUnit", start: span.start, end: span.end }),
    quote: Str.slice(span.start, span.end)(span.sourceText)
  })

const countOf = (outcome: Resolution): number => (Resolution.guards.Ambiguous(outcome) ? outcome.count : 1)

const saturatingProduct = (counts: { readonly left: number; readonly right: number }): number =>
  Num.min(Num.multiply(counts.left, counts.right), Number.MAX_SAFE_INTEGER)

const shiftBy =
  (offset: number) =>
  (outcome: Resolution): Resolution =>
    Resolution.guards.Unique(outcome)
      ? Resolution.cases.Unique.make({
          position: Position.make({
            unit: "Utf16CodeUnit",
            start: outcome.position.start + offset,
            end: outcome.position.end + offset
          }),
          quote: outcome.quote
        })
      : outcome

const resolvePosition = (args: { readonly sourceText: string; readonly position: Position }): Resolution =>
  Result.match(convertPosition(args.position, "Utf16CodeUnit", args.sourceText), {
    onFailure: () => notFound,
    onSuccess: (utf16) => unique({ sourceText: args.sourceText, start: utf16.start, end: utf16.end })
  })

const getUnsafe = A.getUnsafe

const advance = (step: {
  readonly needle: string
  readonly table: ReadonlyArray<number>
  readonly matched: number
  readonly unit: string | undefined
}): number => {
  let next = step.matched
  while (next > 0 && step.unit !== step.needle[next]) {
    next = getUnsafe(step.table, next - 1)
  }
  return step.unit === step.needle[next] ? next + 1 : next
}

const prefixTable = (needle: string): ReadonlyArray<number> => {
  const table = [0]
  let matched = 0
  for (let index = 1; index < needle.length; index++) {
    matched = advance({ needle, table, matched, unit: needle[index] })
    table.push(matched)
  }
  return table
}

const scanMatches = (scan: {
  readonly sourceText: string
  readonly needle: string
  readonly onMatchEnd: (end: number) => void
}): void => {
  const table = prefixTable(scan.needle)
  let matched = 0
  for (let index = 0; index < scan.sourceText.length; index++) {
    matched = advance({ needle: scan.needle, table, matched, unit: scan.sourceText[index] })
    if (matched === scan.needle.length) {
      scan.onMatchEnd(index + 1)
      matched = getUnsafe(table, matched - 1)
    }
  }
}

const isScalarRange = (span: { readonly sourceText: string; readonly start: number; readonly end: number }): boolean =>
  isUtf16Boundary(span.sourceText, span.start) && isUtf16Boundary(span.sourceText, span.end)

const quoteOutcome = (tally: {
  readonly sourceText: string
  readonly hits: number
  readonly first: number
  readonly width: number
}): Resolution => {
  if (tally.hits === 0) {
    return notFound
  }
  return tally.hits === 1
    ? unique({ sourceText: tally.sourceText, start: tally.first, end: tally.first + tally.width })
    : ambiguous(tally.hits)
}

const resolveQuote = (args: { readonly sourceText: string; readonly quote: QuoteSelector }): Resolution => {
  const withPrefix = O.match(args.quote.prefix, {
    onNone: () => args.quote.exact,
    onSome: (prefix) => `${prefix}${args.quote.exact}`
  })
  const needle = O.match(args.quote.suffix, {
    onNone: () => withPrefix,
    onSome: (suffix) => `${withPrefix}${suffix}`
  })
  const prefixLength = O.match(args.quote.prefix, {
    onNone: () => 0,
    onSome: (prefix) => prefix.length
  })
  const width = args.quote.exact.length
  let hits = 0
  let first = 0
  scanMatches({
    sourceText: args.sourceText,
    needle,
    onMatchEnd: (end) => {
      const start = end - needle.length + prefixLength
      if (isScalarRange({ sourceText: args.sourceText, start, end: start + width })) {
        first = hits === 0 ? start : first
        hits++
      }
    }
  })
  return quoteOutcome({ sourceText: args.sourceText, hits, first, width })
}

const resolveRefined = (args: { readonly sourceText: string; readonly refined: RefinedSelector }): Resolution => {
  const base = resolveSelector(args.sourceText, args.refined.base)
  return Resolution.guards.Unique(base)
    ? shiftBy(base.position.start)(resolveSelector(base.quote, args.refined.by))
    : base
}

const resolveRange = (args: { readonly sourceText: string; readonly range: RangeSelector }): Resolution => {
  const from = resolveSelector(args.sourceText, args.range.from)
  const to = resolveSelector(args.sourceText, args.range.to)
  if (Resolution.guards.NotFound(from) || Resolution.guards.NotFound(to)) {
    return notFound
  }
  if (Resolution.guards.Unique(from) && Resolution.guards.Unique(to)) {
    return from.position.start < to.position.start
      ? unique({ sourceText: args.sourceText, start: from.position.start, end: to.position.start })
      : notFound
  }
  return ambiguous(saturatingProduct({ left: countOf(from), right: countOf(to) }))
}

const resolveSelector: {
  (selector: Selector): (sourceText: string) => Resolution
  (sourceText: string, selector: Selector): Resolution
} = dual(2, (sourceText: string, selector: Selector): Resolution =>
  Selector.match(selector, {
    Position: (position) => resolvePosition({ sourceText, position }),
    Quote: (quote) => resolveQuote({ sourceText, quote }),
    Fragment: () => notFound,
    Refined: (refined) => resolveRefined({ sourceText, refined }),
    Range: (range) => resolveRange({ sourceText, range })
  })
)

/**
 * Resolve a selector in one text capture.
 *
 * **Details**
 *
 * - `Position` converts to UTF-16; a refused conversion is `NotFound`.
 * - `Quote` counts every start at a scalar boundary where `exact` matches with
 *   its stated prefix before and suffix after, overlapping matches included,
 *   in one linear scan.
 * - `Fragment` is `NotFound`: no fragment specification is interpreted over
 *   plain text.
 * - `Refined` resolves `by` inside the text `base` selects and shifts it by the
 *   base start; when `base` is not `Unique`, `by` has no segment to apply in
 *   and the outcome is the base's.
 * - `Range` runs from the start of `from` to the start of `to`, exclusive; an
 *   empty or inverted span is `NotFound`.
 * - A `Range` whose part is `NotFound` is `NotFound`; otherwise an `Ambiguous`
 *   part makes it `Ambiguous` with the product of the counts. The product
 *   saturates at `Number.MAX_SAFE_INTEGER`, so a count there is a lower bound and
 *   resolution never throws.
 *
 * @category getters
 */
export const resolve: {
  /**
   * Data-last: selector first, giving a resolver over source text.
   *
   * **Example** (Resolve a quote in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { Resolution, resolve } from "@beep/text/Resolution"
   * import { QuoteSelector } from "@beep/text/Selector"
   *
   * const second = QuoteSelector.make({ exact: "1 U.S. 1", prefix: O.some("; "), suffix: O.none() })
   * Resolution.guards.Unique(pipe("😀 1 U.S. 1; 1 U.S. 1", resolve(second))) // => true
   * ```
   */
  (selector: Selector): (sourceText: string) => Resolution
  /**
   * Data-first: source text and selector in one call.
   *
   * **Example** (A repeated passage is ambiguous)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Resolution, resolve } from "@beep/text/Resolution"
   * import { QuoteSelector } from "@beep/text/Selector"
   *
   * const repeated = QuoteSelector.make({ exact: "1 U.S. 1", prefix: O.none(), suffix: O.none() })
   * Resolution.guards.Ambiguous(resolve("😀 1 U.S. 1; 1 U.S. 1", repeated)) // => true
   * const second = QuoteSelector.make({ exact: "1 U.S. 1", prefix: O.some("; "), suffix: O.none() })
   * Resolution.guards.Unique(resolve("😀 1 U.S. 1; 1 U.S. 1", second)) // => true
   * ```
   */
  (sourceText: string, selector: Selector): Resolution
} = resolveSelector
