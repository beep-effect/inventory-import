import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import { flow, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { IRIReference } from "@beep/iri/Iri"
import type {
  WebAnnotationAnchorRefusal,
  WebAnnotationAnchorRefused,
  WebAnnotationSelector
} from "@beep/rdf/Adapters/WebAnnotation"
import {
  WebAnnotation,
  WebAnnotationTarget,
  textAnchorToWebAnnotationTarget,
  webAnnotationTargetToTextAnchor
} from "@beep/rdf/Adapters/WebAnnotation"
import { withStatics } from "@beep/schema/SchemaUtils"
import { TextAnchor } from "@beep/text/TextAnchor"

import { fcRuns } from "./support/fcRuns.ts"

const SOURCE = Result.getOrThrow(S.decodeResult(IRIReference)("https://example.org/document"))
const ASTRAL = "A😀B"

const decodeTarget = flow(S.decodeResult(WebAnnotationTarget), Result.getOrThrow)
const encodeTarget = flow(S.encodeResult(WebAnnotationTarget), Result.getOrThrow)

const targetOf = (...selector: ReadonlyArray<WebAnnotationSelector.Encoded>) =>
  decodeTarget({ source: SOURCE, selector })

const encodeOver = (options: { readonly anchor: TextAnchor; readonly sourceText: string }) =>
  textAnchorToWebAnnotationTarget(options.anchor, { source: SOURCE, sourceText: options.sourceText })

const refusalOf = <A>(result: Result.Result<A, WebAnnotationAnchorRefused>): O.Option<WebAnnotationAnchorRefusal> =>
  result.pipe(
    Result.getFailure,
    O.map((refused) => refused.reason)
  )

const assertRefused = <A>(options: {
  readonly result: Result.Result<A, WebAnnotationAnchorRefused>
  readonly reason: WebAnnotationAnchorRefusal
}) => assertSome(refusalOf(options.result), options.reason)

const anchorOf = (options: { readonly startChar: number; readonly endChar: number; readonly quote: string }) =>
  TextAnchor.make(options)

const position = (options: { readonly start: number; readonly end: number }) =>
  ({ type: "TextPositionSelector", start: options.start, end: options.end }) as const

const quote = (options: { readonly exact: string; readonly prefix?: string; readonly suffix?: string }) =>
  ({
    type: "TextQuoteSelector",
    exact: options.exact,
    ...O.match(O.fromUndefinedOr(options.prefix), { onNone: () => ({}), onSome: (prefix) => ({ prefix }) }),
    ...O.match(O.fromUndefinedOr(options.suffix), { onNone: () => ({}), onSome: (suffix) => ({ suffix }) })
  }) as const

const FRAGMENT = { type: "FragmentSelector", value: "section-1" } as const

const PrintableBmpOrAstralEmojiPick = S.Int.check(S.isBetween({ minimum: 0x20, maximum: 0x2fff + 64 }))

const toCodePoint = (pick: number): number => (pick > 0x2fff ? 0x1f600 + (pick - 0x3000) : pick)

const between = (bounds: { readonly minimum: number; readonly maximum: number }) =>
  Arbitrary.schema(S.Int.check(S.isBetween(bounds)))

const anchorCase = Arbitrary.flatMap(
  Arbitrary.array(Arbitrary.schema(PrintableBmpOrAstralEmojiPick), { minLength: 1, maxLength: 40 }),
  (picks) => {
    const codePoints = A.map(picks, toCodePoint)
    const utf16 = A.scan(codePoints, 0, (offset, codePoint) => offset + (codePoint > 0xffff ? 2 : 1))
    const text = A.join(
      A.map(codePoints, (codePoint) => String.fromCodePoint(codePoint)),
      ""
    )
    return Arbitrary.flatMap(between({ minimum: 0, maximum: codePoints.length - 1 }), (first) =>
      Arbitrary.map(between({ minimum: first + 1, maximum: codePoints.length }), (last) => {
        const startChar = A.getUnsafe(utf16, first)
        const endChar = A.getUnsafe(utf16, last)
        return {
          text,
          points: { start: first, end: last },
          anchor: anchorOf({ startChar, endChar, quote: Str.slice(startChar, endChar)(text) })
        }
      })
    )
  }
)

const runs = { arbitrary: fcRuns(100) }

describe("@beep/rdf TextAnchor and Web Annotation codec", () => {
  it.prop(
    "P2-OA decoding an encoded anchor gives the anchor back",
    [anchorCase],
    ([{ text, points, anchor }]) => {
      const target = Result.getOrThrow(encodeOver({ anchor, sourceText: text }))
      expect(encodeTarget(target).selector).toEqual([position(points), quote({ exact: anchor.quote })])
      expect(Result.getOrThrow(webAnnotationTargetToTextAnchor(target, text))).toEqual(anchor)
    },
    runs
  )

  it("P2-OA wire offsets are code points for an anchor after an astral character", () => {
    const anchor = anchorOf({ startChar: 3, endChar: 4, quote: "B" })
    const target = Result.getOrThrow(encodeOver({ anchor, sourceText: ASTRAL }))
    expect(encodeTarget(target)).toEqual({
      source: SOURCE,
      selector: [position({ start: 2, end: 3 }), quote({ exact: "B" })]
    })
    expect(Result.getOrThrow(webAnnotationTargetToTextAnchor(target, ASTRAL))).toEqual(anchor)
  })

  it("P2-OA an anchor that splits a surrogate pair is refused on encode", () => {
    assertRefused({
      result: encodeOver({ anchor: anchorOf({ startChar: 1, endChar: 2, quote: "\ud83d" }), sourceText: ASTRAL }),
      reason: "SplitBoundary"
    })
  })

  it("P2-OA wire offsets past the text and empty wire ranges are refused", () => {
    assertRefused({
      result: webAnnotationTargetToTextAnchor(targetOf(position({ start: 9, end: 12 })), ASTRAL),
      reason: "OutOfRange"
    })
    assertRefused({
      result: webAnnotationTargetToTextAnchor(targetOf(position({ start: 2, end: 2 })), ASTRAL),
      reason: "EmptyRange"
    })
  })

  it("P2-OA a position-only target takes its quote from the text", () => {
    const anchor = pipe(
      targetOf(position({ start: 4, end: 9 })),
      webAnnotationTargetToTextAnchor("The quick brown fox")
    )
    expect(Result.getOrThrow(anchor)).toEqual(anchorOf({ startChar: 4, endChar: 9, quote: "quick" }))
  })

  it("P2-OA a quote-only target decodes only when it resolves uniquely", () => {
    const text = "alpha beta alpha"
    const decode = (selector: ReturnType<typeof quote>) => webAnnotationTargetToTextAnchor(targetOf(selector), text)
    expect(Result.getOrThrow(decode(quote({ exact: "beta" })))).toEqual(
      anchorOf({ startChar: 6, endChar: 10, quote: "beta" })
    )
    assertRefused({ result: decode(quote({ exact: "alpha" })), reason: "Ambiguous" })
    assertRefused({ result: decode(quote({ exact: "gamma" })), reason: "NotFound" })
    expect(Result.getOrThrow(decode(quote({ exact: "alpha", prefix: "beta " })))).toEqual(
      anchorOf({ startChar: 11, endChar: 16, quote: "alpha" })
    )
  })

  it("P2-OA disagreeing selectors are refused", () => {
    const decode = (...selectors: ReadonlyArray<WebAnnotationSelector.Encoded>) =>
      webAnnotationTargetToTextAnchor(targetOf(...selectors), ASTRAL)
    assertRefused({ result: decode(position({ start: 0, end: 1 }), quote({ exact: "B" })), reason: "SelectorConflict" })
    assertRefused({
      result: decode(position({ start: 0, end: 1 }), position({ start: 2, end: 3 })),
      reason: "SelectorConflict"
    })
    assertRefused({ result: decode(quote({ exact: "A" }), quote({ exact: "B" })), reason: "SelectorConflict" })
    assertRefused({
      result: decode(position({ start: 2, end: 3 }), quote({ exact: "B", prefix: "A" })),
      reason: "SelectorConflict"
    })
    assertRefused({
      result: decode(position({ start: 2, end: 3 }), quote({ exact: "B", suffix: "!" })),
      reason: "SelectorConflict"
    })
  })

  it("P2-OA repeated selectors that agree decode to one anchor", () => {
    const anchor = anchorOf({ startChar: 3, endChar: 4, quote: "B" })
    expect(
      Result.getOrThrow(
        webAnnotationTargetToTextAnchor(
          targetOf(position({ start: 2, end: 3 }), position({ start: 2, end: 3 }), quote({ exact: "B", prefix: "😀" })),
          ASTRAL
        )
      )
    ).toEqual(anchor)
    const text = "x ab y ab z"
    expect(
      Result.getOrThrow(
        webAnnotationTargetToTextAnchor(
          targetOf(quote({ exact: "ab", prefix: "x " }), quote({ exact: "ab", suffix: " y" })),
          text
        )
      )
    ).toEqual(anchorOf({ startChar: 2, endChar: 4, quote: "ab" }))
  })

  it.prop(
    "P2-OA re-encoding a decoded target keeps the anchor and writes both selectors",
    [anchorCase],
    ([{ text, points, anchor }]) => {
      const before = Str.slice(0, anchor.startChar)(text)
      const after = Str.slice(anchor.endChar)(text)
      const wirePosition = position(points)
      const positionOnlyGainsQuote = targetOf(wirePosition)
      const quoteUniqueByWholeTextContextDropsContext = targetOf(
        quote({ exact: anchor.quote, prefix: before, suffix: after })
      )
      const fragmentAndContextBesidePositionAreDropped = targetOf(
        FRAGMENT,
        wirePosition,
        quote({ exact: anchor.quote, prefix: before, suffix: after })
      )
      const targets = [
        positionOnlyGainsQuote,
        quoteUniqueByWholeTextContextDropsContext,
        fragmentAndContextBesidePositionAreDropped
      ]
      for (const target of targets) {
        const decoded = Result.getOrThrow(webAnnotationTargetToTextAnchor(target, text))
        expect(decoded).toEqual(anchor)
        const reencoded = Result.getOrThrow(encodeOver({ anchor: decoded, sourceText: text }))
        expect(encodeTarget(reencoded).selector).toEqual([wirePosition, quote({ exact: anchor.quote })])
        expect(Result.getOrThrow(webAnnotationTargetToTextAnchor(reencoded, text))).toEqual(decoded)
      }
    },
    runs
  )

  it("P2-OA re-encoding a context-free quote-only target adds its position", () => {
    const decoded = Result.getOrThrow(webAnnotationTargetToTextAnchor(targetOf(quote({ exact: "B" })), ASTRAL))
    const reencoded = Result.getOrThrow(encodeOver({ anchor: decoded, sourceText: ASTRAL }))
    expect(encodeTarget(reencoded).selector).toEqual([position({ start: 2, end: 3 }), quote({ exact: "B" })])
  })

  it("P2-OA a single-selector annotation keeps its wire bytes", () => {
    const json =
      '{"id":"https://example.com/annotations/1","type":"Annotation","target":{"source":"https://example.com/documents/1","selector":{"type":"TextQuoteSelector","exact":"Alice"}}}'
    const codec = S.fromJsonString(WebAnnotation).pipe(
      withStatics((schema) => ({
        decodeResult: S.decodeResult(schema),
        encodeResult: S.encodeResult(schema)
      }))
    )
    const annotation = Result.getOrThrow(codec.decodeResult(json))
    expect(A.map(annotation.target.selector, (selector) => selector.type)).toEqual(["TextQuoteSelector"])
    expect(Result.getOrThrow(codec.encodeResult(annotation))).toBe(json)
  })

  it("P2-OA ill-formed text, a misquoted anchor and a target without a text selector are refused", () => {
    assertRefused({
      result: encodeOver({ anchor: anchorOf({ startChar: 1, endChar: 2, quote: "A" }), sourceText: "\ud800AB" }),
      reason: "IllFormedText"
    })
    assertRefused({
      result: encodeOver({ anchor: anchorOf({ startChar: 0, endChar: 1, quote: "B" }), sourceText: ASTRAL }),
      reason: "SelectorConflict"
    })
    assertRefused({
      result: webAnnotationTargetToTextAnchor(targetOf(quote({ exact: "B" })), "\ud800 B"),
      reason: "IllFormedText"
    })
    assertRefused({ result: webAnnotationTargetToTextAnchor(targetOf(FRAGMENT), ASTRAL), reason: "NoTextSelector" })
    expect(
      Result.getOrThrow(webAnnotationTargetToTextAnchor(targetOf(FRAGMENT, quote({ exact: "B" })), ASTRAL))
    ).toEqual(anchorOf({ startChar: 3, endChar: 4, quote: "B" }))
  })
})
