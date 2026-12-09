/**
 * Finds the first balanced pair of delimiters in a text, and the range of each balanced pair. A delimiter that has no partner is never reported as balanced.
 *
 * **Details**
 *
 * Ported from balanced-match@4.0.4 (https://github.com/juliangruber/balanced-match, MIT); its notice is in the package's LICENSE.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Regex from "effect/RegExp"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./identity.ts"

/**
 * The first balanced delimiter section of a string, with the text around and inside it.
 *
 * **Details**
 *
 * Delimiter offsets identify the opening and closing delimiters; `pre`, `body`,
 * and `post` contain the text before, inside, and after the section.
 *
 * **Example** (Read a balanced section)
 *
 * ```ts
 * import { BalancedResult } from "./balancedMatch.ts"
 *
 * const section = BalancedResult.make({ start: 3, end: 9, pre: "pre", body: "a{b}c", post: "post" })
 * section.body // => "a{b}c"
 * ```
 *
 * @category models
 */
export class BalancedResult extends S.Opaque<BalancedResult, { readonly brand: unique symbol }>()(
  S.Struct({
    body: S.String.pipe(S.annotateKey({ description: "The text between the balanced delimiters." })),
    end: S.Finite.check(S.isInt(), S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The offset of the closing delimiter." })
    ),
    post: S.String.pipe(S.annotateKey({ description: "The text after the closing delimiter." })),
    pre: S.String.pipe(S.annotateKey({ description: "The text before the opening delimiter." })),
    start: S.Finite.check(S.isInt(), S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The offset of the opening delimiter." })
    )
  }).pipe(
    $I.annotate("BalancedResult", {
      description: "The first balanced delimiter section of a string, with the text around and inside it."
    })
  )
) {}

export declare namespace BalancedResult {
  /**
   * `BalancedResult` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly body: string
    readonly end: number
    readonly post: string
    readonly pre: string
    readonly start: number
  }
}

const maybeMatch: {
  (reg: RegExp, str: string): string | null
  (str: string): (reg: RegExp) => string | null
} = dual(2, (reg: RegExp, str: string): string | null => {
  const m = O.getOrNull(Str.match(reg)(str))
  return m !== null ? m[0] : null
})

/**
 * Finds the first balanced `a ... b` section of `str`, including its delimiter
 * offsets and the text before, inside and after it.
 *
 * **Details**
 *
 * Returns `false` when no balanced pair exists.
 *
 * **Example** (Extract a nested brace body)
 *
 * ```ts
 * import { balanced } from "./balancedMatch.ts"
 *
 * const result = balanced("{", "}", "pre{a{b}c}post")
 * result === false ? false : result.body // => "a{b}c"
 * balanced("{", "}", "plain") // => false
 * ```
 *
 * @category converting
 */
export const balanced: {
  /**
   * Data-last: the closing delimiter and the text, then the opening delimiter.
   *
   * **Example** (Find a brace body from the opening delimiter)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { balanced } from "./balancedMatch.ts"
   *
   * pipe("{", balanced("}", "plain")) // => false
   * ```
   */
  (b: string | RegExp, str: string): (a: string | RegExp) => BalancedResult | false
  /**
   * Data-first: the opening delimiter, the closing delimiter and the text.
   *
   * **Example** (Find no pair in plain text)
   *
   * ```ts
   * import { balanced } from "./balancedMatch.ts"
   *
   * balanced("{", "}", "plain") // => false
   * ```
   */
  (a: string | RegExp, b: string | RegExp, str: string): BalancedResult | false
} = dual(3, (a: string | RegExp, b: string | RegExp, str: string): BalancedResult | false => {
  const ma = a instanceof RegExp ? maybeMatch(a, str) : a
  const mb = b instanceof RegExp ? maybeMatch(b, str) : b

  if (ma === null || mb === null) return false
  const r = range(ma, mb, str)
  if (r === undefined) return false

  return BalancedResult.make({
    start: r[0],
    end: r[1],
    pre: Str.slice(0, r[0])(str),
    body: Str.slice(r[0] + ma.length, r[1])(str),
    post: Str.slice(r[1] + mb.length)(str)
  })
})

/**
 * Locates the delimiter offsets of the first balanced `a ... b` pair in `str`.
 *
 * **Details**
 *
 * Returns `undefined` when no balanced pair exists.
 *
 * **Example** (Locate opening and closing braces)
 *
 * ```ts
 * import { range } from "./balancedMatch.ts"
 *
 * range("{", "}", "a{b}c") // => [1, 3]
 * range("{", "}", "plain") // => undefined
 * ```
 *
 * @category converting
 */
export const range: {
  /**
   * Data-last: the closing delimiter and the text, then the opening delimiter.
   *
   * **Example** (Locate a pair in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { range } from "./balancedMatch.ts"
   *
   * pipe("{", range("}", "a{b}c")) // => [1, 3]
   * ```
   */
  (b: string, str: string): (a: string) => undefined | [number, number]
  /**
   * Data-first: the opening delimiter, the closing delimiter and the text.
   *
   * **Example** (Locate opening and closing braces)
   *
   * ```ts
   * import { range } from "./balancedMatch.ts"
   *
   * range("{", "}", "a{b}c") // => [1, 3]
   * ```
   */
  (a: string, b: string, str: string): undefined | [number, number]
} = dual(3, (a: string, b: string, str: string): undefined | [number, number] => {
  const opening = new RegExp(Regex.escape(a), "g")
  const closing = new RegExp(Regex.escape(b), "g")
  const ai = searchReusedDelimiterClampedForEmpty(opening, str, 0)
  const bi = searchReusedDelimiterClampedForEmpty(closing, str, ai + 1)
  if (ai < 0 || bi <= 0) return undefined
  if (a === b) return [ai, bi]
  return scanRange(opening, closing, str, ai, bi)
})

const searchReusedDelimiterClampedForEmpty: {
  (delimiter: RegExp, str: string, from: number): number
  (str: string, from: number): (delimiter: RegExp) => number
} = dual(3, (delimiter: RegExp, str: string, from: number): number => {
  delimiter.lastIndex = Math.min(from, str.length)
  const match = delimiter.exec(str)
  if (match === null) return -1
  return match.index
})

interface MutableBalancedRangeCursor {
  ai: number
  readonly begs: Array<number>
  bi: number
  i: number
  left: number
  result: undefined | [number, number]
  right: number | undefined
}

const scanRange: {
  (a: RegExp, b: RegExp, str: string, ai: number, bi: number): undefined | [number, number]
  (b: RegExp, str: string, ai: number, bi: number): (a: RegExp) => undefined | [number, number]
} = dual(5, (a: RegExp, b: RegExp, str: string, ai: number, bi: number): undefined | [number, number] => {
  const scan: MutableBalancedRangeCursor = {
    ai,
    bi,
    i: ai,
    left: str.length,
    right: undefined,
    result: undefined,
    begs: []
  }
  while (scan.i >= 0 && scan.result === undefined) rangeStep(scan, a, b, str)
  return A.isReadonlyArrayNonEmpty(scan.begs) && scan.right !== undefined ? [scan.left, scan.right] : scan.result
})

const rangeStep: {
  (scan: MutableBalancedRangeCursor, a: RegExp, b: RegExp, str: string): void
  (a: RegExp, b: RegExp, str: string): (scan: MutableBalancedRangeCursor) => void
} = dual(4, (scan: MutableBalancedRangeCursor, a: RegExp, b: RegExp, str: string): void => {
  if (scan.i === scan.ai) {
    scan.begs.push(scan.i)
    scan.ai = searchReusedDelimiterClampedForEmpty(a, str, scan.i + 1)
  } else if (scan.begs.length === 1) {
    for (const r of scan.begs.splice(-1)) scan.result = [r, scan.bi]
  } else {
    closeInnerPair(scan, b, str)
  }
  scan.i = scan.ai < scan.bi && scan.ai >= 0 ? scan.ai : scan.bi
})

const closeInnerPair: {
  (scan: MutableBalancedRangeCursor, b: RegExp, str: string): void
  (b: RegExp, str: string): (scan: MutableBalancedRangeCursor) => void
} = dual(3, (scan: MutableBalancedRangeCursor, b: RegExp, str: string): void => {
  const beg = scan.begs.pop()
  if (beg !== undefined && beg < scan.left) {
    scan.left = beg
    scan.right = scan.bi
  }
  scan.bi = searchReusedDelimiterClampedForEmpty(b, str, scan.i + 1)
})
