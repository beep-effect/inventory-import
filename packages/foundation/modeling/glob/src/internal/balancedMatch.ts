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
import * as MutableRef from "effect/MutableRef"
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
 * @see {@link BalancedResult.Encoded} for fields such as `body` and `end`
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
   * @see {@link BalancedResult} for the schema that checks fields such as `body` and `end`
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
 * @category getters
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
 * @category getters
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
  (b: string, str: string): (a: string) => undefined | readonly [number, number]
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
  (a: string, b: string, str: string): undefined | readonly [number, number]
} = dual(3, (a: string, b: string, str: string): undefined | readonly [number, number] => {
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

interface BalancedRangeCursor {
  readonly ai: MutableRef.MutableRef<number>
  readonly bi: MutableRef.MutableRef<number>
  readonly i: MutableRef.MutableRef<number>
  readonly left: MutableRef.MutableRef<number>
  readonly result: MutableRef.MutableRef<undefined | readonly [number, number]>
  readonly right: MutableRef.MutableRef<number | undefined>
}

const scanRange: {
  (a: RegExp, b: RegExp, str: string, ai: number, bi: number): undefined | readonly [number, number]
  (b: RegExp, str: string, ai: number, bi: number): (a: RegExp) => undefined | readonly [number, number]
} = dual(5, (a: RegExp, b: RegExp, str: string, ai: number, bi: number): undefined | readonly [number, number] => {
  const scan: BalancedRangeCursor = {
    ai: MutableRef.make(ai),
    bi: MutableRef.make(bi),
    i: MutableRef.make(ai),
    left: MutableRef.make(str.length),
    right: MutableRef.make<number | undefined>(undefined),
    result: MutableRef.make<undefined | readonly [number, number]>(undefined)
  }
  const begs: Array<number> = []
  while (MutableRef.get(scan.i) >= 0 && MutableRef.get(scan.result) === undefined) rangeStep(scan, begs, a, b, str)
  const right = MutableRef.get(scan.right)
  return A.isReadonlyArrayNonEmpty(begs) && right !== undefined
    ? [MutableRef.get(scan.left), right]
    : MutableRef.get(scan.result)
})

const rangeStep: {
  (scan: BalancedRangeCursor, begs: Array<number>, a: RegExp, b: RegExp, str: string): void
  (begs: Array<number>, a: RegExp, b: RegExp, str: string): (scan: BalancedRangeCursor) => void
} = dual(5, (scan: BalancedRangeCursor, begs: Array<number>, a: RegExp, b: RegExp, str: string): void => {
  const i = MutableRef.get(scan.i)
  if (i === MutableRef.get(scan.ai)) {
    begs.push(i)
    MutableRef.set(scan.ai, searchReusedDelimiterClampedForEmpty(a, str, i + 1))
  } else if (begs.length === 1) {
    for (const r of begs.splice(-1)) MutableRef.set(scan.result, [r, MutableRef.get(scan.bi)])
  } else {
    closeInnerPair(scan, begs, b, str)
  }
  const nextAi = MutableRef.get(scan.ai)
  const nextBi = MutableRef.get(scan.bi)
  MutableRef.set(scan.i, nextAi < nextBi && nextAi >= 0 ? nextAi : nextBi)
})

const closeInnerPair: {
  (scan: BalancedRangeCursor, begs: Array<number>, b: RegExp, str: string): void
  (begs: Array<number>, b: RegExp, str: string): (scan: BalancedRangeCursor) => void
} = dual(4, (scan: BalancedRangeCursor, begs: Array<number>, b: RegExp, str: string): void => {
  const beg = begs.pop()
  if (beg !== undefined && beg < MutableRef.get(scan.left)) {
    MutableRef.set(scan.left, beg)
    MutableRef.set(scan.right, MutableRef.get(scan.bi))
  }
  MutableRef.set(scan.bi, searchReusedDelimiterClampedForEmpty(b, str, MutableRef.get(scan.i) + 1))
})
