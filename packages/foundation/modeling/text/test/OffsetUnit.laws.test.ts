import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertFalse, assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { rangeIn, scalarRangeIn } from "@beep/text/Arbitrary"
import type { UnitConversionRefusal } from "@beep/text/OffsetUnit"
import { OffsetUnit, Position, UnitConversionRefused, convertPosition, slicePosition } from "@beep/text/OffsetUnit"

import { fcRuns } from "./support/fcRuns.ts"
import { wellFormedText } from "./support/generators.ts"

const runs = { arbitrary: fcRuns(100) }

const unitArbitrary = Arbitrary.schema(OffsetUnit)

const splittableInUtf16AndUtf8AstralArbitrary = S.Int.check(S.isBetween({ minimum: 0x10000, maximum: 0x10ffff })).pipe(
  Arbitrary.schema,
  Arbitrary.map((codePoint) => String.fromCodePoint(codePoint))
)

const caseWithGeneratorBoundariesArbitrary = Arbitrary.flatMap(wellFormedText, (generated) =>
  Arbitrary.map(
    Arbitrary.all([
      scalarRangeIn(generated.codePoints.length),
      unitArbitrary,
      unitArbitrary,
      unitArbitrary,
      splittableInUtf16AndUtf8AstralArbitrary
    ]),
    ([range, u, v, w, astral]) => ({ ...generated, range, u, v, w, astral })
  )
)

const positionOf: {
  (
    range: { readonly first: number; readonly last: number },
    unit: OffsetUnit
  ): (boundaries: Record<OffsetUnit, A.NonEmptyReadonlyArray<number>>) => Position
  (
    boundaries: Record<OffsetUnit, A.NonEmptyReadonlyArray<number>>,
    range: { readonly first: number; readonly last: number },
    unit: OffsetUnit
  ): Position
} = dual(
  3,
  (
    boundaries: Record<OffsetUnit, A.NonEmptyReadonlyArray<number>>,
    range: { readonly first: number; readonly last: number },
    unit: OffsetUnit
  ): Position => Position.make({ unit, ...rangeIn(boundaries[unit])(range) })
)

const refusal: {
  (unit: OffsetUnit, start: number, end: number): (reason: UnitConversionRefusal) => UnitConversionRefused
  (reason: UnitConversionRefusal, unit: OffsetUnit, start: number, end: number): UnitConversionRefused
} = dual(4, (reason: UnitConversionRefusal, unit: OffsetUnit, start: number, end: number) =>
  UnitConversionRefused.make({ reason, position: Position.make({ unit, start, end }) })
)

describe("@beep/text OffsetUnit laws", () => {
  it.prop(
    "L1-2 unit conversion is a bijection on valid boundaries and refuses split surrogates",
    [caseWithGeneratorBoundariesArbitrary],
    ([{ text, boundaries, range, u, v, w, astral }]) => {
      const p = positionOf(boundaries, range, u)
      const inV = Result.getOrThrow(convertPosition(p, v, text))
      expect(inV, "conversion lands on the independently computed position in the target unit").toEqual(
        positionOf(boundaries, range, v)
      )
      const thereAndBack = convertPosition(inV, u, text)
      assertSuccess(thereAndBack, p)
      const uToVToW = convertPosition(inV, w, text)
      assertSuccess(uToVToW, Result.getOrThrow(convertPosition(p, w, text)))
      const scalarsOfRange = A.join(A.take(A.drop(A.fromIterable(text), range.first), range.last - range.first), "")
      for (const unit of OffsetUnit.literals) {
        assertSuccess(slicePosition(positionOf(boundaries, range, unit), text), scalarsOfRange)
      }
      const scalars = A.fromIterable(text)
      const astralAtRangeStart = A.join(
        A.appendAll(A.append(A.take(scalars, range.first), astral), A.drop(scalars, range.first)),
        ""
      )
      const at16 = rangeIn(boundaries["Utf16CodeUnit"])(range).start
      const at8 = rangeIn(boundaries["Utf8Byte"])(range).start
      assertFailure(
        convertPosition(
          Position.make({ unit: "Utf16CodeUnit", start: at16 + 1, end: at16 + 2 }),
          v,
          astralAtRangeStart
        ),
        refusal("SplitBoundary", "Utf16CodeUnit", at16 + 1, at16 + 2)
      )
      assertFailure(
        convertPosition(Position.make({ unit: "Utf8Byte", start: at8 + 1, end: at8 + 4 }), w, astralAtRangeStart),
        refusal("SplitBoundary", "Utf8Byte", at8 + 1, at8 + 4)
      )
    },
    runs
  )

  it("L1-2 refuses a boundary inside a surrogate pair", () => {
    assertFailure(
      convertPosition(Position.make({ unit: "Utf16CodeUnit", start: 1, end: 2 }), "UnicodeCodePoint", "A😀B"),
      refusal("SplitBoundary", "Utf16CodeUnit", 1, 2)
    )
    assertFailure(
      convertPosition(Position.make({ unit: "Utf16CodeUnit", start: 2, end: 3 }), "Utf8Byte", "A😀B"),
      refusal("SplitBoundary", "Utf16CodeUnit", 2, 3)
    )
    const slicingInItsOwnUnitStillChecksBothBoundaries = slicePosition(
      Position.make({ unit: "Utf16CodeUnit", start: 2, end: 3 }),
      "A😀B"
    )
    assertFailure(slicingInItsOwnUnitStillChecksBothBoundaries, refusal("SplitBoundary", "Utf16CodeUnit", 2, 3))
  })

  it("L1-2 refuses a boundary inside a UTF-8 sequence", () => {
    assertFailure(
      convertPosition(Position.make({ unit: "Utf8Byte", start: 0, end: 1 }), "Utf16CodeUnit", "é"),
      refusal("SplitBoundary", "Utf8Byte", 0, 1)
    )
    assertFailure(
      convertPosition(Position.make({ unit: "Utf8Byte", start: 1, end: 2 }), "Utf16CodeUnit", "é"),
      refusal("SplitBoundary", "Utf8Byte", 1, 2)
    )
    assertFailure(
      convertPosition(Position.make({ unit: "Utf8Byte", start: 1, end: 3 }), "UnicodeCodePoint", "A€"),
      refusal("SplitBoundary", "Utf8Byte", 1, 3)
    )
  })

  it("L1-2 refuses a boundary past the text", () => {
    assertFailure(
      convertPosition(Position.make({ unit: "UnicodeCodePoint", start: 1, end: 4 }), "Utf16CodeUnit", "abc"),
      refusal("OutOfRange", "UnicodeCodePoint", 1, 4)
    )
    assertFailure(
      convertPosition(Position.make({ unit: "Utf8Byte", start: 5, end: 6 }), "Utf8Byte", "abc"),
      refusal("OutOfRange", "Utf8Byte", 5, 6)
    )
    assertFailure(
      slicePosition(Position.make({ unit: "Utf16CodeUnit", start: 0, end: 1 }), ""),
      refusal("OutOfRange", "Utf16CodeUnit", 0, 1)
    )
  })

  it("L1-2 refuses a lone surrogate before the end boundary", () => {
    assertFailure(
      convertPosition(Position.make({ unit: "Utf16CodeUnit", start: 1, end: 2 }), "Utf8Byte", "\ud800X"),
      refusal("IllFormedText", "Utf16CodeUnit", 1, 2)
    )
    assertFailure(
      convertPosition(Position.make({ unit: "UnicodeCodePoint", start: 0, end: 2 }), "Utf16CodeUnit", "X\udc00"),
      refusal("IllFormedText", "UnicodeCodePoint", 0, 2)
    )
    const loneSurrogateAfterEndIsNeverRead = convertPosition(
      Position.make({ unit: "UnicodeCodePoint", start: 0, end: 1 }),
      "Utf8Byte",
      "😀\ud800"
    )
    assertSuccess(loneSurrogateAfterEndIsNeverRead, Position.make({ unit: "Utf8Byte", start: 0, end: 4 }))
  })

  it("L1-2 converts through the pipeable forms", () => {
    const b = Position.make({ unit: "UnicodeCodePoint", start: 2, end: 3 })
    assertSuccess(
      convertPosition("Utf16CodeUnit", "A😀B")(b),
      Position.make({ unit: "Utf16CodeUnit", start: 3, end: 4 })
    )
    assertSuccess(slicePosition("A😀B")(b), "B")
    expect(Str.length(Result.getOrThrow(slicePosition(b, "A😀B")))).toBe(1)
  })

  it("L1-2 a position is non-empty and encodes with its tag", () => {
    const position = Position.make({ unit: "Utf8Byte", start: 0, end: 3 })
    const encoded = Result.getOrThrow(S.encodeResult(Position)(position))
    assertFalse(S.is(Position)(Struct.assign(encoded, { start: 3 })))
    expect(encoded).toHaveProperty("_tag", "Position")
    expect(encoded).toMatchObject({ unit: "Utf8Byte", start: 0, end: 3 })
  })
})
