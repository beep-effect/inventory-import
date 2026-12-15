import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { AlignedSegment, CaptureMismatch, LocatorMap } from "@beep/text/LocatorMap"
import { Position } from "@beep/text/OffsetUnit"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { normalizeText } from "@beep/text/TextNormalization"

import { capture } from "./support/capture.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { locatorStep, wellFormedText } from "./support/generators.ts"

const a = capture({ name: "a", text: "a" })
const b = capture({ name: "b", text: "b" })
const c = capture({ name: "c", text: "c" })

const at: {
  (end: number): (start: number) => Position
  (start: number, end: number): Position
} = dual(2, (start: number, end: number) => Position.make({ unit: "Utf16CodeUnit", start, end }))
const kept: {
  (to: Position): (from: Position) => ReturnType<typeof AlignedSegment.cases.Kept.make>
  (from: Position, to: Position): ReturnType<typeof AlignedSegment.cases.Kept.make>
} = dual(2, (from: Position, to: Position) => AlignedSegment.cases.Kept.make({ from, to }))
const rewritten: {
  (to: Position): (from: Position) => ReturnType<typeof AlignedSegment.cases.Rewritten.make>
  (from: Position, to: Position): ReturnType<typeof AlignedSegment.cases.Rewritten.make>
} = dual(2, (from: Position, to: Position) => AlignedSegment.cases.Rewritten.make({ from, to }))

const isLocatorMap = S.is(LocatorMap)
const encodeWithoutLocatorMapCheck = S.encodeEffect(
  S.Struct({ from: SourceTextIdentity, to: SourceTextIdentity, segments: S.Array(AlignedSegment) })
)
const decodeLocatorMap = S.decodeEffect(LocatorMap)

const composed: {
  (second: ReadonlyArray<AlignedSegment>): (first: ReadonlyArray<AlignedSegment>) => ReadonlyArray<AlignedSegment>
  (first: ReadonlyArray<AlignedSegment>, second: ReadonlyArray<AlignedSegment>): ReadonlyArray<AlignedSegment>
} = dual(
  2,
  (first: ReadonlyArray<AlignedSegment>, second: ReadonlyArray<AlignedSegment>) =>
    Result.getOrThrow(
      LocatorMap.compose(
        LocatorMap.make({ from: a, to: b, segments: first }),
        LocatorMap.make({ from: b, to: c, segments: second })
      )
    ).segments
)

describe("@beep/text LocatorMap", () => {
  it("accepts ordered, disjoint UTF-16 segments with gaps on either side", () => {
    expect(isLocatorMap({ from: a, to: b, segments: [] })).toBe(true)
    expect(isLocatorMap({ from: a, to: b, segments: [kept(at(0, 2), at(1, 3)), rewritten(at(3, 4), at(3, 9))] })).toBe(
      true
    )
  })

  it.effect(
    "refuses non-UTF-16 positions, overlaps on either side and kept segments that change width",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | LocatorMap> {
      const codePoints = Position.make({ unit: "UnicodeCodePoint", start: 0, end: 1 })
      for (const segments of [
        [kept(codePoints, at(0, 1))],
        [rewritten(at(0, 1), codePoints)],
        [kept(at(0, 2), at(0, 2)), kept(at(1, 3), at(2, 4))],
        [kept(at(0, 2), at(0, 2)), kept(at(2, 4), at(1, 3))],
        [kept(at(2, 4), at(2, 4)), kept(at(0, 2), at(0, 2))],
        [kept(at(0, 2), at(0, 3))]
      ]) {
        const encoded = yield* encodeWithoutLocatorMapCheck({ from: a, to: b, segments })
        const refused = yield* Effect.flip(decodeLocatorMap(encoded))
        expect(refused.message).toContain("Expected UTF-16 segments, ordered and disjoint on both sides")
      }
    })
  )

  it("maps a capture to itself with one kept segment", () => {
    expect(LocatorMap.identity(a, 5)).toEqual(LocatorMap.make({ from: a, to: a, segments: [kept(at(0, 5), at(0, 5))] }))
    expect(LocatorMap.identity(a, 0).segments).toEqual([])
  })

  it("refuses to compose maps that do not meet at one capture", () => {
    const first = LocatorMap.identity(a, 2)
    const second = LocatorMap.identity(b, 2)
    assertFailure(LocatorMap.compose(first, second), CaptureMismatch.make({ left: a, right: b }))
  })

  it("composes kept pieces pointwise and rewritten chains as one segment", () => {
    const Nfkc = normalizeText("ﬁ-\nne", "Nfkc")
    const dehyphenated = normalizeText(Nfkc.text, "Dehyphenate")
    expect(dehyphenated.text).toBe("fine")
    expect(
      composed(Nfkc.segments, dehyphenated.segments),
      "NFKC then de-hyphenation of ﬁ-\\nne: the ligature, the break and the letter after it become one rewrite"
    ).toEqual([rewritten(at(0, 4), at(0, 3)), kept(at(4, 5), at(3, 4))])
    expect(
      composed([kept(at(0, 4), at(0, 4))], [kept(at(0, 2), at(0, 2)), kept(at(2, 4), at(3, 5))]),
      "a cut of the second map inside a kept segment of the first splits it; both pieces stay kept"
    ).toEqual([kept(at(0, 2), at(0, 2)), kept(at(2, 4), at(3, 5))])
    expect(
      composed([rewritten(at(0, 1), at(0, 2)), kept(at(1, 3), at(2, 4))], [rewritten(at(0, 3), at(0, 1))]),
      "a kept segment of one map over a rewritten one of the other is rewritten, the kept cut mapped pointwise"
    ).toEqual([rewritten(at(0, 2), at(0, 1))])
  })

  it("drops a piece that touches a gap of either map", () => {
    const firstLeavesMiddleOneToTwoUncovered = [kept(at(0, 1), at(0, 1)), kept(at(1, 4), at(2, 5))]
    const secondLeavesMiddleThreeToFourUncovered = [kept(at(0, 3), at(0, 3)), kept(at(4, 5), at(4, 5))]
    expect(composed(firstLeavesMiddleOneToTwoUncovered, secondLeavesMiddleThreeToFourUncovered)).toEqual([
      kept(at(0, 1), at(0, 1)),
      kept(at(1, 2), at(2, 3)),
      kept(at(3, 4), at(4, 5))
    ])
    expect(composed([], secondLeavesMiddleThreeToFourUncovered)).toEqual([])
    expect(
      composed([rewritten(at(0, 1), at(0, 3))], [kept(at(0, 1), at(0, 1)), kept(at(2, 3), at(1, 2))]),
      "a rewrite of the first map hides the second map's cuts, so its one piece spans the second map's gap and drops"
    ).toEqual([])
    expect(
      composed([rewritten(at(0, 1), at(0, 3))], [kept(at(0, 1), at(0, 1)), kept(at(1, 3), at(2, 4))]),
      "the same piece over two second-map segments that meet is kept, as one rewrite"
    ).toEqual([rewritten(at(0, 1), at(0, 4))])
  })

  it("absorbs into a rewrite the text the second map inserts inside a rewrite of the first", () => {
    expect(
      composed([rewritten(at(0, 2), at(0, 2))], [kept(at(0, 1), at(0, 1)), kept(at(1, 2), at(2, 3))]),
      "ab to xy as a whole, then _ inserted between x and y: the middle offset 1 has no preimage, so one rewrite"
    ).toEqual([rewritten(at(0, 2), at(0, 3))])
  })

  it.effect.prop(
    "round-trips a generated locator map between generated captures through its encoding",
    [
      Arbitrary.schema(SourceTextIdentity),
      Arbitrary.schema(SourceTextIdentity),
      Arbitrary.flatMap(wellFormedText, ({ text }) => locatorStep(text))
    ],
    Effect.fnUntraced(function* ([from, to, { segments }]): Effect.fn.Return<void, S.SchemaError> {
      const map = LocatorMap.make({ from, to, segments })
      const encoded = yield* S.encodeEffect(LocatorMap)(map)
      const decoded = yield* S.decodeEffect(LocatorMap)(encoded)
      expect(decoded).toEqual(map)
    }),
    { arbitrary: fcRuns(100) }
  )

  it.effect(
    "encodes and decodes a locator map",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const map = LocatorMap.make({
        from: a,
        to: b,
        segments: [kept(at(0, 1), at(0, 1)), rewritten(at(1, 2), at(1, 3))]
      })
      const encoded = yield* S.encodeEffect(LocatorMap)(map)
      const decoded = yield* S.decodeEffect(LocatorMap)(encoded)
      expect(decoded).toEqual(map)
    })
  )
})
