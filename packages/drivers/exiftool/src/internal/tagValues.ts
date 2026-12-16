/**
 * How a value of an exiftool JSON record is read as text or as a number: exiftool writes a number as a JSON number
 * or as text, so both readings accept both, and a number that is not finite is never read.
 *
 * @packageDocumentation
 */

import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

/**
 * A finite number read from a JSON number or from text, none for anything else.
 *
 * **Example** (Read a number written as text)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { finiteNumberOf } from "./tagValues.ts"
 *
 * O.isSome(finiteNumberOf("12.5")) // => true
 * O.isNone(finiteNumberOf("Infinity")) // => true
 * ```
 *
 * @category converting
 */
export const finiteNumberOf = (value: unknown): O.Option<number> => {
  if (P.isNumber(value)) return O.liftPredicate(value, Number.isFinite)
  if (P.isString(value)) return O.filter(Num.parse(value), Number.isFinite)
  return O.none()
}

/**
 * A value read as text: text as it is, a finite number in its decimal form, none for anything else.
 *
 * **Example** (Read a number as text)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { textOf } from "./tagValues.ts"
 *
 * O.isSome(textOf(8)) // => true
 * O.isNone(textOf(true)) // => true
 * ```
 *
 * @category converting
 */
export const textOf = (value: unknown): O.Option<string> =>
  P.isString(value) ? O.some(value) : O.map(finiteNumberOf(value), (number) => `${number}`)
