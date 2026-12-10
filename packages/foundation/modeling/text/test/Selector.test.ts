import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { IRI } from "@beep/iri/Iri"
import { OffsetUnit, Position } from "@beep/text/OffsetUnit"
import { FragmentSelector, QuoteSelector, RangeSelector, RefinedSelector, Selector } from "@beep/text/Selector"

import { fcRuns } from "./support/fcRuns.ts"

const encode = (selector: Selector) => Result.getOrThrow(Selector.encodeResult(selector))
const iri = (value: string) => IRI.make(value)

const between = (bounds: { readonly minimum: number; readonly maximum: number }) =>
  Arbitrary.schema(S.Int.check(S.isBetween(bounds)))

const SPECIFICATIONS: A.NonEmptyReadonlyArray<IRI> = [
  iri("http://www.w3.org/TR/media-frags/"),
  iri("http://tools.ietf.org/rfc/rfc5147"),
  iri("http://www.w3.org/TR/xpointer/")
]

const optionalText = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.Boolean), Arbitrary.schema(S.String)]),
  ([present, text]) => (present ? O.some(text) : O.none())
)

const positionWithPositiveWidthArbitrary = Arbitrary.map(
  Arbitrary.all([
    Arbitrary.schema(OffsetUnit),
    between({ minimum: 0, maximum: 10_000 }),
    between({ minimum: 1, maximum: 500 })
  ]),
  ([unit, start, width]) => Position.make({ unit, start, end: start + width })
)

const quoteArbitrary = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(S.NonEmptyString), optionalText, optionalText]),
  ([exact, prefix, suffix]) => QuoteSelector.make({ exact, prefix, suffix })
)

const fragmentArbitrary = Arbitrary.map(
  Arbitrary.all([between({ minimum: 0, maximum: SPECIFICATIONS.length - 1 }), Arbitrary.schema(S.NonEmptyString)]),
  ([pick, value]) => FragmentSelector.make({ conformsTo: A.getUnsafe(SPECIFICATIONS, pick), value })
)

const leafArbitrary: Arbitrary.Arbitrary<Selector> = Arbitrary.flatMap(
  between({ minimum: 0, maximum: 2 }),
  (kind): Arbitrary.Arbitrary<Selector> =>
    kind === 0 ? positionWithPositiveWidthArbitrary : kind === 1 ? quoteArbitrary : fragmentArbitrary
)

const selectorAt = (maxCompositeDepth: number): Arbitrary.Arbitrary<Selector> =>
  maxCompositeDepth === 0
    ? leafArbitrary
    : Arbitrary.flatMap(between({ minimum: 0, maximum: 2 }), (kind) =>
        kind === 0
          ? leafArbitrary
          : Arbitrary.map(
              Arbitrary.all([selectorAt(maxCompositeDepth - 1), selectorAt(maxCompositeDepth - 1)]),
              ([left, right]) =>
                kind === 1
                  ? RefinedSelector.make({ base: left, by: right })
                  : RangeSelector.make({ from: left, to: right })
            )
      )

describe("@beep/text Selector", () => {
  it("encodes each case to its Web Annotation shape", () => {
    const position = Position.make({ unit: "UnicodeCodePoint", start: 2, end: 3 })
    const quote = QuoteSelector.make({ exact: "B", prefix: O.some("😀"), suffix: O.none() })
    const fragment = FragmentSelector.make({ conformsTo: A.headNonEmpty(SPECIFICATIONS), value: "page=2" })

    expect(encode(position)).toEqual({ _tag: "Position", unit: "UnicodeCodePoint", start: 2, end: 3 })
    expect(encode(quote)).toEqual({ _tag: "Quote", exact: "B", prefix: "😀" })
    expect(encode(fragment)).toEqual({
      _tag: "Fragment",
      conformsTo: "http://www.w3.org/TR/media-frags/",
      value: "page=2"
    })
    expect(encode(RefinedSelector.make({ base: position, by: quote }))).toEqual({
      _tag: "Refined",
      base: { _tag: "Position", unit: "UnicodeCodePoint", start: 2, end: 3 },
      by: { _tag: "Quote", exact: "B", prefix: "😀" }
    })
    expect(encode(RangeSelector.make({ from: quote, to: fragment }))).toEqual({
      _tag: "Range",
      from: { _tag: "Quote", exact: "B", prefix: "😀" },
      to: { _tag: "Fragment", conformsTo: "http://www.w3.org/TR/media-frags/", value: "page=2" }
    })
  })

  it("refuses an empty quote, an empty position, a relative specification and a nested invalid case", () => {
    expect(Selector.is({ _tag: "Quote", exact: "" })).toBe(false)
    expect(Selector.is({ _tag: "Position", unit: "Utf16CodeUnit", start: 4, end: 4 })).toBe(false)
    expect(Selector.is({ _tag: "Fragment", conformsTo: "media-frags", value: "page=2" })).toBe(false)
    expect(
      Selector.is({
        _tag: "Refined",
        base: { _tag: "Quote", exact: "fact" },
        by: { _tag: "Range", from: { _tag: "Quote", exact: "a" }, to: { _tag: "Quote", exact: "" } }
      })
    ).toBe(false)
    expect(Selector.is({ _tag: "Anchor", exact: "fact" })).toBe(false)
  })

  it.prop(
    "round-trips a recursive selector through its JSON encoding",
    [selectorAt(3)],
    ([selector]) => {
      const json = Result.getOrThrow(Selector.FromJson.encodeResult(selector))
      const decoded = Result.getOrThrow(Selector.FromJson.decodeResult(json))
      expect(decoded).toEqual(selector)
      const sameVariant = Selector.match(selector, {
        Position: () => Selector.guards.Position(decoded),
        Quote: () => Selector.guards.Quote(decoded),
        Fragment: () => Selector.guards.Fragment(decoded),
        Refined: () => Selector.guards.Refined(decoded),
        Range: () => Selector.guards.Range(decoded)
      })
      expect(sameVariant).toBe(true)
    },
    { arbitrary: fcRuns(100) }
  )
})
