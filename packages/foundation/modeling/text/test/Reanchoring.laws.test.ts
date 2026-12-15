import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { anchoredOn, rangeIn, scalarRangeIn, sourceFor } from "@beep/text/Arbitrary"
import { AlignedSegment, LocatorMap } from "@beep/text/LocatorMap"
import type { PreimageMintError } from "@beep/text/Occurrence"
import { Anchored, mintOccurrenceId } from "@beep/text/Occurrence"
import { Position } from "@beep/text/OffsetUnit"
import { normalizeQuote } from "@beep/text/QuoteKey"
import { Reanchoring, reanchor } from "@beep/text/Reanchoring"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import type { TextNormalization as Normalization } from "@beep/text/TextNormalization"
import { TextNormalization, normalizeText } from "@beep/text/TextNormalization"
import type { VerifiedTextAnchorError } from "@beep/text/VerifiedTextAnchor"
import { VerifySourceTextIdentityInput, verifySourceTextIdentity } from "@beep/text/VerifiedTextAnchor"

import { capture } from "./support/capture.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { anchoredCase, locatorStep, normalizationText, sha256, wellFormedText } from "./support/generators.ts"

const runs = { arbitrary: fcRuns(100) }

const verifiedOf: {
  (sourceText: string): (source: SourceTextIdentity) => ReturnType<typeof verifySourceTextIdentity>
  (source: SourceTextIdentity, sourceText: string): ReturnType<typeof verifySourceTextIdentity>
} = dual(2, (source: SourceTextIdentity, sourceText: string) =>
  verifySourceTextIdentity(VerifySourceTextIdentityInput.make({ expectedSource: source, source, sourceText }))
)

const at: {
  (end: number): (start: number) => Position
  (start: number, end: number): Position
} = dual(2, (start: number, end: number) => Position.make({ unit: "Utf16CodeUnit", start, end }))

const isMapped = (outcome: Reanchoring): outcome is Reanchoring & { readonly to: Anchored } =>
  !Reanchoring.guards.Unmapped(outcome)

const rangeOf = (outcome: Reanchoring & { readonly to: Anchored }) => Anchored.range(outcome.to)

const utf16ScalarBoundariesOf = (text: string): A.NonEmptyReadonlyArray<number> =>
  A.scan(A.fromIterable(text), 0, (offset, scalar) => offset + scalar.length)

const occurrenceThroughTwoGappedStepsCase = Arbitrary.flatMap(wellFormedText, (first) =>
  Arbitrary.flatMap(locatorStep(first.text), (f) =>
    Arbitrary.flatMap(locatorStep(f.target), (g) =>
      Arbitrary.map(
        Arbitrary.all({
          range: scalarRangeIn(first.codePoints.length),
          a: sourceFor(sha256)(first.text),
          b: sourceFor(sha256)(f.target),
          c: sourceFor(sha256)(g.target)
        }),
        ({ range, a, b, c }) => ({
          anchored: anchoredOn(a, first.text, rangeIn(first.boundaries["Utf16CodeUnit"])(range)),
          f: LocatorMap.make({ from: a, to: b, segments: f.segments }),
          g: LocatorMap.make({ from: b, to: c, segments: g.segments }),
          texts: { b: f.target, c: g.target }
        })
      )
    )
  )
)

const nonEmptySaltedTextWithScalarRangeCase = Arbitrary.flatMap(normalizationText, (salted) => {
  const text = `${salted}a`
  const boundaries = utf16ScalarBoundariesOf(text)
  return Arbitrary.map(scalarRangeIn(boundaries.length - 1), (range) => ({ text, range: rangeIn(boundaries)(range) }))
})

const normalizationMap: {
  (
    text: string,
    normalization: Normalization
  ): (from: SourceTextIdentity) => { readonly map: LocatorMap; readonly to: SourceTextIdentity; readonly text: string }
  (
    from: SourceTextIdentity,
    text: string,
    normalization: Normalization
  ): { readonly map: LocatorMap; readonly to: SourceTextIdentity; readonly text: string }
} = dual(3, (from: SourceTextIdentity, text: string, normalization: Normalization) => {
  const normalized = normalizeText(text, normalization)
  const to = capture({ name: `${normalization}-of-${from.sourceRef}`, text: normalized.text })
  return { map: LocatorMap.make({ from, to, segments: normalized.segments }), to, text: normalized.text }
})

const throughNormalization: {
  (normalization: Normalization, start: number, end: number): (text: string) => Outcome
  (text: string, normalization: Normalization, start: number, end: number): Outcome
} = dual(
  4,
  Effect.fnUntraced(function* (
    text: string,
    normalization: Normalization,
    start: number,
    end: number
  ): Effect.fn.Return<Reanchoring, PreimageMintError | VerifiedTextAnchorError, Digest.Digest> {
    const from = capture({ name: "a", text: text })
    const { map, to, text: targetText } = normalizationMap(from, text, normalization)
    const target = yield* verifiedOf(to, targetText)
    return yield* reanchor(anchoredOn(from, text, { start, end }), map, target)
  })
)

const throughSegments: {
  (targetText: string, segments: ReadonlyArray<AlignedSegment>, start: number, end: number): (text: string) => Outcome
  (text: string, targetText: string, segments: ReadonlyArray<AlignedSegment>, start: number, end: number): Outcome
} = dual(
  5,
  Effect.fnUntraced(function* (
    text: string,
    targetText: string,
    segments: ReadonlyArray<AlignedSegment>,
    start: number,
    end: number
  ): Effect.fn.Return<Reanchoring, PreimageMintError | VerifiedTextAnchorError, Digest.Digest> {
    const from = capture({ name: "a", text: text })
    const to = capture({ name: "b", text: targetText })
    const target = yield* verifiedOf(to, targetText)
    return yield* reanchor(LocatorMap.make({ from, to, segments }), target)(anchoredOn(from, text, { start, end }))
  })
)

type Outcome = Effect.Effect<Reanchoring, PreimageMintError | VerifiedTextAnchorError, Digest.Digest>

const expectMapped: {
  (tag: "Exact" | "Widened", quote: string): (outcome: Outcome) => Outcome
  (outcome: Outcome, tag: "Exact" | "Widened", quote: string): Outcome
} = dual(3, (outcome: Outcome, tag: "Exact" | "Widened", quote: string): Outcome =>
  Effect.map(outcome, (mapped) => {
    expect(Reanchoring.guards[tag](mapped)).toBe(true)
    expect(isMapped(mapped) && Anchored.quote(mapped.to)).toBe(quote)
    return mapped
  })
)

const expectUnmapped: {
  (reason: string): (outcome: Outcome) => Outcome
  (outcome: Outcome, reason: string): Outcome
} = dual(2, (outcome: Outcome, reason: string): Outcome =>
  Effect.map(outcome, (unmapped) => {
    expect(Reanchoring.guards.Unmapped(unmapped) && unmapped.reason).toBe(reason)
    return unmapped
  })
)

const kept: {
  (to: Position): (from: Position) => ReturnType<typeof AlignedSegment.cases.Kept.make>
  (from: Position, to: Position): ReturnType<typeof AlignedSegment.cases.Kept.make>
} = dual(2, (from: Position, to: Position) => AlignedSegment.cases.Kept.make({ from, to }))
const rewritten: {
  (to: Position): (from: Position) => ReturnType<typeof AlignedSegment.cases.Rewritten.make>
  (from: Position, to: Position): ReturnType<typeof AlignedSegment.cases.Rewritten.make>
} = dual(2, (from: Position, to: Position) => AlignedSegment.cases.Rewritten.make({ from, to }))

it.layer(Digest.layerWebCrypto, { timeout: "30 seconds" })("@beep/text Reanchoring laws", (it) => {
  it.effect.prop(
    "L1-3 reanchoring is lax-functorial and exact and natural on Exact under NFKC and de-hyphenation",
    [occurrenceThroughTwoGappedStepsCase],
    Effect.fnUntraced(function* ([{ anchored, f, g, texts }]): Effect.fn.Return<
      void,
      PreimageMintError | VerifiedTextAnchorError,
      Digest.Digest
    > {
      const b = yield* verifiedOf(f.to, texts.b)
      const c = yield* verifiedOf(g.to, texts.c)
      const composite = Result.getOrThrow(LocatorMap.compose(f, g))
      const first = yield* reanchor(anchored, f, b)
      const direct = yield* reanchor(anchored, composite, c)
      expect(direct.from).toBe(first.from)
      if (!isMapped(first)) {
        return
      }
      const second = yield* reanchor(first.to, g, c)
      const firstTarget = yield* mintOccurrenceId(first.to)
      expect(second.from).toBe(firstTarget)
      if (isMapped(second) && isMapped(direct)) {
        expect(rangeOf(direct).start, "the stepwise range is inside the composite range").toBeLessThanOrEqual(
          rangeOf(second).start
        )
        expect(rangeOf(second).end, "the stepwise range is inside the composite range").toBeLessThanOrEqual(
          rangeOf(direct).end
        )
      }
      if (Reanchoring.guards.Exact(first) && Reanchoring.guards.Exact(second)) {
        expect(direct).toEqual(Reanchoring.cases.Exact.make({ from: first.from, to: second.to }))
      }
    }),
    runs
  )

  it.effect.prop(
    "L1-3 the identity map gives Exact with the same id",
    [anchoredCase],
    Effect.fnUntraced(function* ([{ text, source, anchored }]): Effect.fn.Return<
      void,
      PreimageMintError | VerifiedTextAnchorError,
      Digest.Digest
    > {
      const target = yield* verifiedOf(source, text)
      const outcome = yield* reanchor(anchored, LocatorMap.identity(source, Str.length(text)), target)
      expect(Reanchoring.guards.Exact(outcome)).toBe(true)
      if (isMapped(outcome)) {
        const id = yield* mintOccurrenceId(outcome.to)
        expect(outcome.to).toEqual(anchored)
        expect(id).toBe(outcome.from)
      }
    }),
    runs
  )

  it.effect.prop(
    "L1-3 on Exact the target quote is the normalization of the source quote",
    [nonEmptySaltedTextWithScalarRangeCase],
    Effect.fnUntraced(function* ([{ text, range }]): Effect.fn.Return<
      void,
      PreimageMintError | VerifiedTextAnchorError,
      Digest.Digest
    > {
      const from = capture({ name: "a", text: text })
      const anchored = anchoredOn(from, text, range)
      const quote = Anchored.quote(anchored)
      for (const normalization of TextNormalization.literals) {
        const { map, to, text: targetText } = normalizationMap(from, text, normalization)
        const target = yield* verifiedOf(to, targetText)
        const outcome = yield* reanchor(anchored, map, target)
        expect(isMapped(outcome), "a normalization map has no gap, so an occurrence always maps").toBe(true)
        if (Reanchoring.guards.Exact(outcome)) {
          expect(Anchored.quote(outcome.to)).toBe(normalizeText(quote, normalization).text)
        }
      }
      const Nfkc = normalizationMap(from, text, "Nfkc")
      const dehyphenated = normalizationMap(Nfkc.to, Nfkc.text, "Dehyphenate")
      const composite = Result.getOrThrow(LocatorMap.compose(Nfkc.map, dehyphenated.map))
      const target = yield* verifiedOf(dehyphenated.to, dehyphenated.text)
      const outcome = yield* reanchor(anchored, composite, target)
      expect(isMapped(outcome), "de-hyphenation after NFKC maps through the composite map").toBe(true)
      if (Reanchoring.guards.Exact(outcome)) {
        expect(Anchored.quote(outcome.to)).toBe(normalizeQuote(quote, "nfkc-dehyphenate/v1"))
      }
    }),
    runs
  )

  it.effect(
    "L1-3 NFKC fixtures map exactly on cluster edges and widen inside a cluster",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError | VerifiedTextAnchorError, Digest.Digest> {
      yield* expectMapped(throughNormalization("ﬁnal ①", "Nfkc", 0, 6), "Exact", "final 1")
      yield* expectMapped(throughNormalization("ﬁnal ①", "Nfkc", 1, 5), "Exact", "nal ")
      yield* expectMapped(throughNormalization("ﬁnal ①", "Nfkc", 0, 1), "Exact", "fi")
      yield* expectMapped(throughNormalization("ﬁnal ①", "Nfkc", 5, 6), "Exact", "1")
      yield* expectMapped(throughNormalization("é", "Nfkc", 0, 1), "Exact", "é")
      yield* expectMapped(throughNormalization("é", "Nfkc", 0, 2), "Exact", "é")
      yield* expectMapped(throughNormalization("é", "Nfkc", 0, 1), "Widened", "é")
      yield* expectMapped(throughNormalization("ㄱㅏ", "Nfkc", 0, 2), "Exact", "가")
      yield* expectMapped(throughNormalization("ㄱㅏ", "Nfkc", 0, 1), "Widened", "가")
      const script = yield* expectMapped(throughNormalization("𝒳", "Nfkc", 0, 2), "Exact", "X")
      expect(isMapped(script) && rangeOf(script), "𝒳 is two UTF-16 units and becomes the one unit X").toEqual(at(0, 1))
      const zAloneInItsMarkCluster = throughNormalization("Zﾞ̣", "Nfkc", 0, 1)
      yield* expectMapped(zAloneInItsMarkCluster, "Widened", "Ẓ゙")
      yield* expectMapped(throughNormalization("Zﾞ̣", "Nfkc", 0, 3), "Exact", "Ẓ゙")
    })
  )

  it.effect(
    "L1-3 de-hyphenation fixtures map a whole word exactly and widen a cut before the lookahead letter",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError | VerifiedTextAnchorError, Digest.Digest> {
      yield* expectMapped(throughNormalization("exam-\nple", "Dehyphenate", 0, 9), "Exact", "example")
      for (const end of [4, 5, 6]) {
        yield* expectMapped(throughNormalization("exam-\nple", "Dehyphenate", 0, end), "Widened", "examp")
      }
      expect(normalizeText("a-\nb-\nc", "Dehyphenate").segments).toEqual([rewritten(at(0, 7), at(0, 3))])
      yield* expectMapped(throughNormalization("a-\nb-\nc", "Dehyphenate", 3, 4), "Widened", "abc")
    })
  )

  it.effect(
    "L1-3 inserted target text widens, and gaps, wrong captures and tampered targets do not map",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError | VerifiedTextAnchorError, Digest.Digest> {
      const around = [kept(at(0, 1), at(0, 1)), kept(at(1, 2), at(2, 3))]
      yield* expectMapped(throughSegments("ab", "aXb", around, 0, 2), "Widened", "aXb")
      yield* expectMapped(throughSegments("ab", "aXb", around, 0, 1), "Exact", "a")
      const gapped = [kept(at(0, 1), at(0, 1))]
      yield* expectUnmapped(throughSegments("ab", "a", gapped, 0, 2), "OutsideMap")
      yield* expectUnmapped(throughSegments("ab", "a", gapped, 1, 2), "OutsideMap")
      const gapOverDeletedB = [kept(at(0, 1), at(0, 1)), kept(at(2, 3), at(1, 2))]
      yield* expectUnmapped(throughSegments("abc", "ac", gapOverDeletedB, 0, 3), "OutsideMap")
      yield* expectUnmapped(throughSegments("abc", "ac", gapOverDeletedB, 1, 3), "OutsideMap")
      yield* expectMapped(throughSegments("abc", "ac", gapOverDeletedB, 0, 1), "Exact", "a")
      yield* expectMapped(throughSegments("abc", "ac", gapOverDeletedB, 2, 3), "Exact", "c")
      const tampered = [kept(at(0, 3), at(0, 3))]
      yield* expectUnmapped(throughSegments("abc", "abd", tampered, 0, 3), "QuoteMismatch")
      yield* expectMapped(throughSegments("abc", "abd", tampered, 0, 2), "Exact", "ab")

      const a = capture({ name: "a", text: "ab" })
      const b = capture({ name: "b", text: "ab" })
      const other = capture({ name: "other", text: "ab" })
      const map = LocatorMap.make({ from: a, to: b, segments: LocatorMap.identity(a, 2).segments })
      const anchored = anchoredOn(a, "ab", { start: 0, end: 2 })
      const stray = anchoredOn(other, "ab", { start: 0, end: 2 })
      const target = yield* verifiedOf(b, "ab")
      const otherTarget = yield* verifiedOf(other, "ab")
      const strayId = yield* mintOccurrenceId(stray)
      const unmapped = yield* expectUnmapped(reanchor(stray, map, target), "CaptureMismatch")
      expect(unmapped.from).toBe(strayId)
      yield* expectUnmapped(reanchor(anchored, map, otherTarget), "CaptureMismatch")
      yield* expectMapped(reanchor(anchored, map, target), "Exact", "ab")
    })
  )

  it.effect(
    "L1-3 a composite rewrite absorbs text the second step inserted inside the first step's rewrite",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError | VerifiedTextAnchorError, Digest.Digest> {
      const a = capture({ name: "a", text: "ab" })
      const b = capture({ name: "b", text: "xy" })
      const c = capture({ name: "c", text: "x_y" })
      const f = LocatorMap.make({ from: a, to: b, segments: [rewritten(at(0, 2), at(0, 2))] })
      const g = LocatorMap.make({ from: b, to: c, segments: [kept(at(0, 1), at(0, 1)), kept(at(1, 2), at(2, 3))] })
      const composite = Result.getOrThrow(LocatorMap.compose(f, g))
      expect(
        composite.segments,
        "ab to xy as a whole, then _ inserted between x and y: offset 1 has no preimage, so one rewrite of ab to x_y"
      ).toEqual([rewritten(at(0, 2), at(0, 3))])
      const anchored = anchoredOn(a, "ab", { start: 0, end: 2 })
      const middle = yield* verifiedOf(b, "xy")
      const target = yield* verifiedOf(c, "x_y")
      const first = yield* expectMapped(reanchor(anchored, f, middle), "Exact", "xy")
      const direct = yield* expectMapped(reanchor(anchored, composite, target), "Exact", "x_y")
      if (isMapped(first) && isMapped(direct)) {
        const second = yield* expectMapped(reanchor(first.to, g, target), "Widened", "x_y")
        expect(isMapped(second) && rangeOf(second)).toEqual(rangeOf(direct))
      }
    })
  )

  it.effect(
    "L1-3 a target range that splits a scalar or runs past the target text does not map",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError | VerifiedTextAnchorError, Digest.Digest> {
      const halves = [rewritten(at(0, 1), at(0, 1)), rewritten(at(1, 2), at(1, 3))]
      yield* expectUnmapped(throughSegments("xy", "😀c", halves, 0, 1), "SplitBoundary")
      yield* expectMapped(throughSegments("xy", "😀c", halves, 0, 2), "Exact", "😀c")
      const past = [rewritten(at(0, 2), at(0, 5))]
      yield* expectUnmapped(throughSegments("ab", "a", past, 0, 2), "SplitBoundary")
    })
  )
})
