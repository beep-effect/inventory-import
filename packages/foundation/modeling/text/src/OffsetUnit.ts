/**
 * Offset units, unit-tagged text positions and the conversion between units.
 *
 * **Details**
 *
 * A `Position` is a non-empty half-open range `[start, end)` counted in one
 * declared unit. `Utf16CodeUnit` is the canonical stored unit; code points
 * and UTF-8 bytes are what other tools put on the wire. Conversion is a
 * bijection on valid boundaries and refuses, as a value, a boundary that falls
 * inside a scalar, past the text, or after a lone surrogate.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"
import { convertBoundaries } from "./internal/scalars.ts"

/**
 * Unit of a text position; `Utf16CodeUnit` is the canonical stored unit.
 *
 * **Details**
 *
 * Grapheme clusters are not a unit: they change with the Unicode version.
 *
 * **Example** (Check a unit)
 *
 * ```ts
 * import { OffsetUnit } from "@beep/text/OffsetUnit"
 *
 * OffsetUnit.is.Utf8Byte("Utf8Byte") // => true
 * ```
 *
 * @see {@link OffsetUnit.Encoded} for the input alternatives including `"Utf16CodeUnit"` and `"UnicodeCodePoint"`
 * @category models
 */
export const OffsetUnit = LiteralKit(["Utf16CodeUnit", "UnicodeCodePoint", "Utf8Byte"]).pipe(
  $I.annotate("OffsetUnit", {
    description: "Unit of a text position; `Utf16CodeUnit` is the canonical stored unit."
  })
)

export type OffsetUnit = typeof OffsetUnit.Type

export declare namespace OffsetUnit {
  /**
   * Encoded string literal for {@link OffsetUnit}.
   *
   * @see {@link OffsetUnit} for the schema that distinguishes the cases including `"Utf16CodeUnit"` and `"UnicodeCodePoint"`
   * @category models
   */
  export type Encoded = "Utf16CodeUnit" | "UnicodeCodePoint" | "Utf8Byte"
}

/**
 * A non-empty half-open text position in one unit.
 *
 * **Details**
 *
 * Represents `[start, end)` counted in a declared {@link OffsetUnit}. It is the
 * `Position` case of the selector union.
 *
 * **Example** (Make a code-point position)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const position = Position.make({ unit: "UnicodeCodePoint", start: 1, end: 2 })
 * Result.getOrThrow(Position.encodeResult(position)) // => { _tag: "Position", unit: "UnicodeCodePoint", start: 1, end: 2 }
 * Position.is({ _tag: "Position", unit: "Utf8Byte", start: 2, end: 2 }) // => false
 * ```
 *
 * @see {@link Position.Encoded} for fields such as `_tag` and `unit`
 * @category models
 */
export class Position extends S.Opaque<Position, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Position", {
    unit: OffsetUnit.annotateKey({ description: "Unit both offsets are counted in." }),
    start: S.Natural.annotateKey({ description: "Inclusive start offset." }),
    end: S.Natural.annotateKey({ description: "Exclusive end offset." })
  })
    .check(
      S.makeFilter(
        (position: { readonly start: number; readonly end: number }) =>
          position.start < position.end ? undefined : "Expected start to be less than end.",
        {
          title: "Position Order",
          description: "A position is non-empty: start is less than end."
        }
      )
    )
    .pipe($I.annotate("Position", { description: "A non-empty half-open text position in one unit." }))
) {
  static readonly is = S.is(Position)
  static readonly encodeResult = S.encodeResult(Position)
}

export declare namespace Position {
  /**
   * Wire shape of a {@link Position}.
   *
   * @see {@link Position} for the schema that checks fields such as `_tag` and `unit`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Position"
    readonly unit: OffsetUnit.Encoded
    readonly start: number
    readonly end: number
  }
}

/**
 * Reason a position could not be converted.
 *
 * **Details**
 *
 * Covers a boundary inside a surrogate pair or multi-byte sequence
 * (`SplitBoundary`), a boundary past the text (`OutOfRange`), or a lone
 * surrogate before the end boundary (`IllFormedText`).
 *
 * **Example** (Check a refusal reason)
 *
 * ```ts
 * import { UnitConversionRefusal } from "@beep/text/OffsetUnit"
 *
 * UnitConversionRefusal.is.SplitBoundary("SplitBoundary") // => true
 * ```
 *
 * @see {@link UnitConversionRefusal.Encoded} for the input alternatives including `"SplitBoundary"` and `"OutOfRange"`
 * @see {@link UnitConversionRefused} for the error that carries this reason
 * @category models
 */
export const UnitConversionRefusal = LiteralKit(["SplitBoundary", "OutOfRange", "IllFormedText"]).pipe(
  $I.annotate("UnitConversionRefusal", { description: "Reason a position could not be converted." })
)

export type UnitConversionRefusal = typeof UnitConversionRefusal.Type

export declare namespace UnitConversionRefusal {
  /**
   * Encoded string literal for {@link UnitConversionRefusal}.
   *
   * @see {@link UnitConversionRefusal} for the schema that distinguishes the cases including `"SplitBoundary"` and `"OutOfRange"`
   * @category models
   */
  export type Encoded = "SplitBoundary" | "OutOfRange" | "IllFormedText"
}

/**
 * A position whose boundaries are not boundaries of the text in the target unit.
 *
 * **Details**
 *
 * Typed refusal of a unit conversion or slice, carrying the position asked for.
 *
 * **Example** (Read a refusal)
 *
 * ```ts
 * import { Position, UnitConversionRefused } from "@beep/text/OffsetUnit"
 *
 * const refused = UnitConversionRefused.make({
 *   reason: "SplitBoundary",
 *   position: Position.make({ unit: "Utf16CodeUnit", start: 1, end: 2 })
 * })
 * refused.reason // => "SplitBoundary"
 * ```
 *
 * @see {@link UnitConversionRefused.Encoded} for fields such as `_tag` and `reason`
 * @category errors
 */
export class UnitConversionRefused extends S.TaggedError<UnitConversionRefused, { readonly brand: unique symbol }>(
  $I.id("UnitConversionRefused")
)(
  "UnitConversionRefused",
  {
    reason: UnitConversionRefusal,
    position: Position
  },
  {
    description: "A position whose boundaries are not boundaries of the text in the target unit."
  }
) {}

export declare namespace UnitConversionRefused {
  /**
   * Wire shape of a {@link UnitConversionRefused} error.
   *
   * @see {@link UnitConversionRefused} for the schema that checks fields such as `_tag` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnitConversionRefused"
    readonly reason: UnitConversionRefusal.Encoded
    readonly position: Position.Encoded
  }
}

/**
 * Convert a position to another unit over the same text.
 *
 * **Details**
 *
 * One forward scan over the code points of `sourceText`. Converting to the
 * position's own unit still checks both boundaries. A boundary inside a
 * surrogate pair or a UTF-8 sequence is `SplitBoundary`, one past the text is
 * `OutOfRange`, and a lone surrogate before the end boundary is
 * `IllFormedText`: such text has no UTF-8 encoding and no agreed code-point
 * count.
 *
 * @category converting
 */
export const convertPosition: {
  /**
   * Data-last: target unit and source text first, giving a function over a position.
   *
   * **Example** (Convert past an astral character in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import { convertPosition, Position } from "@beep/text/OffsetUnit"
   *
   * const b = Position.make({ unit: "UnicodeCodePoint", start: 2, end: 3 })
   * const converted = Result.getOrThrow(pipe(b, convertPosition("Utf16CodeUnit", "A😀B")))
   * converted.start // => 3
   * converted.end // => 4
   * ```
   */
  (unit: OffsetUnit, sourceText: string): (position: Position) => Result.Result<Position, UnitConversionRefused>
  /**
   * Data-first: position, target unit, and source text in one call.
   *
   * **Example** (Convert past an astral character)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { convertPosition, Position } from "@beep/text/OffsetUnit"
   *
   * const b = Position.make({ unit: "UnicodeCodePoint", start: 2, end: 3 })
   * const converted = Result.getOrThrow(convertPosition(b, "Utf16CodeUnit", "A😀B"))
   * converted.start // => 3
   * converted.end // => 4
   * ```
   */
  (position: Position, unit: OffsetUnit, sourceText: string): Result.Result<Position, UnitConversionRefused>
} = dual(
  3,
  (position: Position, unit: OffsetUnit, sourceText: string): Result.Result<Position, UnitConversionRefused> =>
    convertBoundaries(position, unit, sourceText).pipe(
      Result.map(([start, end]) => Position.make({ unit, start, end })),
      Result.mapError((reason) => UnitConversionRefused.make({ reason, position }))
    )
)

/**
 * The text a position selects, read through its UTF-16 conversion.
 *
 * @category getters
 */
export const slicePosition: {
  /**
   * Data-last: source text first, returning a slicer over a position.
   *
   * **Example** (Slice by UTF-8 bytes in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import { Position, slicePosition } from "@beep/text/OffsetUnit"
   *
   * const bytes = Position.make({ unit: "Utf8Byte", start: 1, end: 5 })
   * Result.getOrThrow(pipe(bytes, slicePosition("A😀B"))) // => "😀"
   * ```
   */
  (sourceText: string): (position: Position) => Result.Result<string, UnitConversionRefused>
  /**
   * Data-first: position and source text in one call.
   *
   * **Example** (Slice by UTF-8 bytes)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { Position, slicePosition } from "@beep/text/OffsetUnit"
   *
   * const bytes = Position.make({ unit: "Utf8Byte", start: 1, end: 5 })
   * Result.getOrThrow(slicePosition(bytes, "A😀B")) // => "😀"
   * ```
   */
  (position: Position, sourceText: string): Result.Result<string, UnitConversionRefused>
} = dual(2, (position: Position, sourceText: string): Result.Result<string, UnitConversionRefused> =>
  convertPosition(position, "Utf16CodeUnit", sourceText).pipe(
    Result.map((utf16) => Str.slice(utf16.start, utf16.end)(sourceText))
  )
)
