/**
 * Single-pass boundary conversion between UTF-16 code units, Unicode code points,
 * and UTF-8 bytes over one string.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"

import type { OffsetUnit, Position, UnitConversionRefusal } from "../OffsetUnit.ts"

const isLoneSurrogate = (scalar: string): boolean => scalar.length === 1 && scalar >= "\ud800" && scalar <= "\udfff"

const FIRST_TWO_UTF8_BYTE_SCALAR = String.fromCharCode(0x80)
const FIRST_THREE_UTF8_BYTE_SCALAR = String.fromCharCode(0x800)

const utf8Width = (scalar: string): number =>
  scalar.length === 2 ? 4 : scalar < FIRST_TWO_UTF8_BYTE_SCALAR ? 1 : scalar < FIRST_THREE_UTF8_BYTE_SCALAR ? 2 : 3

type Converted = Result.Result<readonly [start: number, end: number], UnitConversionRefusal>

const COUNTER: R.ReadonlyRecord<OffsetUnit, 0 | 1 | 2> = {
  Utf16CodeUnit: 0,
  UnicodeCodePoint: 1,
  Utf8Byte: 2
}

/**
 * Convert the half-open boundaries of `position` to the unit `to` over `text`.
 *
 * **Details**
 *
 * The scan walks the scalars once, keeping the three running offsets (UTF-16
 * units, scalars, UTF-8 bytes), and records the target offset when the source
 * counter equals a boundary. A boundary the counter steps over is
 * `SplitBoundary`; one past the end of the text is `OutOfRange`; a lone
 * surrogate met before the end boundary is `IllFormedText`. `start < end` holds
 * for every `Position`.
 *
 * @category converting
 */
export const convertBoundaries: {
  /**
   * Data-last: target unit and source text first, returning a converter over a position.
   *
   * **Example** (Convert a code-point position in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import { Position } from "../OffsetUnit.ts"
   * import { convertBoundaries } from "./scalars.ts"
   *
   * const position = Position.make({ unit: "UnicodeCodePoint", start: 2, end: 3 })
   * Result.getOrThrow(pipe(position, convertBoundaries("Utf16CodeUnit", "A😀B"))) // => [3, 4]
   * ```
   */
  (to: OffsetUnit, text: string): (position: Position) => Converted
  /**
   * Data-first: position, target unit, and source text in one call.
   *
   * **Example** (Convert a UTF-8 byte position directly)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { Position } from "../OffsetUnit.ts"
   * import { convertBoundaries } from "./scalars.ts"
   *
   * const position = Position.make({ unit: "Utf8Byte", start: 1, end: 5 })
   * Result.getOrThrow(convertBoundaries(position, "Utf16CodeUnit", "A😀B")) // => [1, 3]
   * ```
   */
  (position: Position, to: OffsetUnit, text: string): Converted
} = dual(3, (position: Position, to: OffsetUnit, text: string): Converted => {
  const source = COUNTER[position.unit]
  const target = COUNTER[to]
  let units = 0
  let scalars = 0
  let bytes = 0
  const read = (counter: 0 | 1 | 2): number => (counter === 0 ? units : counter === 1 ? scalars : bytes)
  let targetStart = -1
  const settle = (): Converted | undefined => {
    const at = read(source)
    if (targetStart < 0 && at >= position.start) {
      if (at > position.start) {
        return Result.fail("SplitBoundary")
      }
      targetStart = read(target)
    }
    if (at < position.end) {
      return undefined
    }
    return at === position.end ? Result.succeed([targetStart, read(target)]) : Result.fail("SplitBoundary")
  }
  for (const scalar of text) {
    const settled = settle()
    if (P.isNotUndefined(settled)) {
      return settled
    }
    if (isLoneSurrogate(scalar)) {
      return Result.fail("IllFormedText")
    }
    units += scalar.length
    scalars += 1
    bytes += utf8Width(scalar)
  }
  const final = settle()
  return P.isNotUndefined(final) ? final : Result.fail("OutOfRange")
})
