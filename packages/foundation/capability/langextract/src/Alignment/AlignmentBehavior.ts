/**
 * Deterministic alignment of model candidates to their source text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual, flow, identity, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { TextAnchor } from "@beep/text/TextAnchor"

import type { ExtractionCandidate } from "../Extraction/ExtractionModel.schema.ts"
import { GroundedExtraction } from "../Extraction/ExtractionModel.schema.ts"
import { $I } from "../internal/identity.ts"
import {
  MAX_FUZZY_QUERY_LENGTH,
  MAX_FUZZY_SOURCE_LENGTH,
  MAX_MINIMAL_FOLD_TRANSITIONS
} from "./AlignmentConfig.schema.ts"
import type { AlignedMatch, AlignedStatus, AlignmentSource, MatchedText, ScoredMatch } from "./AlignmentModel.ts"

const LowerCaseText = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("LowerCaseText", { description: "Text compared without letter case." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const lower = (text: string): string => {
  const lowered = LowerCaseText.decodeOption(text)
  return O.isSome(lowered) ? lowered.value : text
}

// One source can hold a million code points but few distinct ones, so each is lowered once.
const loweredPoints = MutableHashMap.empty<string, string>()

const lowerPoint = (point: string): string => {
  const known = MutableHashMap.get(loweredPoints, point)
  if (O.isSome(known)) return known.value
  const lowered = lower(point)
  MutableHashMap.set(loweredPoints, point, lowered)
  return lowered
}

const alignedAs =
  (status: AlignedStatus) =>
  ([start, text]: MatchedText): AlignedMatch => [status, start, text]

const matchedText = (match: { readonly start: number; readonly text: string }): MatchedText => [
  S.Natural.make(match.start),
  match.text
]

const candidateFields = (candidate: ExtractionCandidate) => ({
  attributes: candidate.attributes,
  confidence: candidate.confidence,
  label: candidate.label,
  text: candidate.text
})

interface UniqueMatchSearch {
  readonly ambiguous: boolean
  readonly match: O.Option<MatchedText>
}

const noMatch: UniqueMatchSearch = { ambiguous: false, match: O.none() }

const findUniqueMatch = (search: {
  readonly sourceText: string
  readonly query: string
  readonly matchAt: (start: number) => O.Option<MatchedText>
}): UniqueMatchSearch =>
  O.all({
    first: Str.indexOf(search.query)(search.sourceText),
    last: Str.lastIndexOf(search.query)(search.sourceText)
  }).pipe(
    O.match({
      onNone: () => noMatch,
      onSome: ({ first, last }): UniqueMatchSearch =>
        Num.Equivalence(first, last)
          ? { ambiguous: false, match: search.matchAt(first) }
          : { ambiguous: true, match: O.none() }
    })
  )

/**
 * Convert a matched slice into the text anchor it covers.
 *
 * **Details**
 *
 * The quote is the matched slice itself, so the anchor's width check holds by
 * construction. Every tier of the aligner matches a non-empty slice; an empty
 * one is a defect and throws.
 *
 * **Example** (Anchor from a matched slice)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { spanFromMatch } from "@beep/langextract/Alignment/AlignmentBehavior"
 *
 * spanFromMatch([S.Natural.make(4), "Lovelace"]).endChar // => 12
 * spanFromMatch([S.Natural.make(4), "Lovelace"]).quote // => "Lovelace"
 * ```
 *
 * @category converting
 */
export const spanFromMatch = ([start, text]: MatchedText): TextAnchor =>
  TextAnchor.make({
    endChar: S.Natural.make(Num.sum(start, Str.length(text))),
    quote: text,
    startChar: start
  })

const findExact = (search: { readonly sourceText: string; readonly query: string }): UniqueMatchSearch =>
  findUniqueMatch({
    sourceText: search.sourceText,
    query: search.query,
    matchAt: (start) => O.some(matchedText({ start, text: search.query }))
  })

interface SourceOffsets {
  readonly ends: ReadonlyArray<number>
  readonly starts: ReadonlyArray<number>
}

interface NormalizedSourceOffsets extends SourceOffsets {
  readonly text: string
}

interface PreparedAlignmentSource {
  readonly lesser: NormalizedSourceOffsets
  readonly minimalFold: MinimalFoldSourceOffsets
  readonly source: AlignmentSource
}

type NormalizedSegment = readonly [sourceStart: number, sourceEnd: number, text: string]

interface MinimalFoldToken {
  readonly encoded: string
  readonly optionalHyphen: boolean
  readonly sourceEnd: number
  readonly sourceStart: number
}

interface MinimalFoldSourceOffsets extends SourceOffsets {
  readonly tokens: ReadonlyArray<MinimalFoldToken>
}

type MinimalFoldBudget = MutableRef.MutableRef<number>

interface MinimalFoldMatchSearch extends UniqueMatchSearch {
  readonly exhausted: boolean
}

const MINIMAL_FOLD_SEGMENTS = /(-[^\S\r\n]*(?:\r\n|[\n\r])[^\S\r\n]*)|(\s+)|([^\s-]+)|(-)/gu
const MINIMAL_FOLD_LITERAL_BASE = 0x10_000
const MINIMAL_FOLD_OPTIONAL_HYPHEN = globalThis.String.fromCodePoint(0x20_000)
const MINIMAL_FOLD_HYPHEN = globalThis.String.fromCodePoint(MINIMAL_FOLD_LITERAL_BASE + 0x2d)

const codeUnitsOf = (text: string): ReadonlyArray<string> => A.take(Str.split(text, ""), Str.length(text))

const normalizedSourceOffsets = (segments: ReadonlyArray<NormalizedSegment>): NormalizedSourceOffsets => ({
  ends: A.flatMap(segments, ([, sourceEnd, text]) => A.map(codeUnitsOf(text), () => sourceEnd)),
  starts: A.flatMap(segments, ([sourceStart, , text]) => A.map(codeUnitsOf(text), () => sourceStart)),
  text: A.join(
    A.map(segments, ([, , text]) => text),
    ""
  )
})

const lowerSegments = (segment: {
  readonly sourceStart: number
  readonly text: string
}): ReadonlyArray<NormalizedSegment> =>
  pipe(
    A.mapAccum(
      A.fromIterable(segment.text),
      segment.sourceStart,
      (pointStart, point): readonly [number, NormalizedSegment] => {
        const pointEnd = Num.sum(pointStart, Str.length(point))
        return [pointEnd, [pointStart, pointEnd, lowerPoint(point)]]
      }
    ),
    ([, segments]) => segments
  )

const lowerWithSourceOffsets = (sourceText: string): NormalizedSourceOffsets =>
  normalizedSourceOffsets(lowerSegments({ sourceStart: 0, text: sourceText }))

const minimalFoldLiteralTokens = ([sourceStart, sourceEnd, text]: NormalizedSegment): ReadonlyArray<MinimalFoldToken> =>
  pipe(
    codeUnitsOf(text),
    A.flatMap((codeUnit) => Str.charCodeAt(codeUnit, 0).pipe(A.fromOption)),
    A.map((code) => ({
      encoded: globalThis.String.fromCodePoint(Num.sum(MINIMAL_FOLD_LITERAL_BASE, code)),
      optionalHyphen: false,
      sourceEnd,
      sourceStart
    }))
  )

const segmentTokens = (segment: {
  readonly match: RegExpMatchArray
  readonly sourceStart: number
}): ReadonlyArray<MinimalFoldToken> => {
  const text = segment.match[0]
  const sourceStart = segment.sourceStart
  const sourceEnd = Num.sum(sourceStart, Str.length(text))
  if (P.isNotUndefined(segment.match[1])) {
    return [{ encoded: MINIMAL_FOLD_OPTIONAL_HYPHEN, optionalHyphen: true, sourceEnd, sourceStart }]
  }
  if (P.isNotUndefined(segment.match[2])) return minimalFoldLiteralTokens([sourceStart, sourceEnd, " "])
  return A.flatMap(lowerSegments({ sourceStart, text }), minimalFoldLiteralTokens)
}

const minimalFoldTokens: (sourceText: string) => ReadonlyArray<MinimalFoldToken> = flow(
  Str.matchAll(MINIMAL_FOLD_SEGMENTS),
  A.fromIterable,
  A.flatMap((match) =>
    O.fromUndefinedOr(match.index).pipe(
      A.fromOption,
      A.flatMap((sourceStart) => segmentTokens({ match, sourceStart }))
    )
  )
)

const minimalFoldWithSourceOffsets = (sourceText: string): MinimalFoldSourceOffsets => {
  const tokens = minimalFoldTokens(sourceText)
  return {
    ends: A.map(tokens, (token) => token.sourceEnd),
    starts: A.map(tokens, (token) => token.sourceStart),
    tokens
  }
}

const matchedTextFromOffsets = (slice: {
  readonly sourceOffsets: SourceOffsets
  readonly sourceText: string
  readonly normalizedStart: number
  readonly normalizedLength: number
}): O.Option<MatchedText> =>
  O.all({
    end: A.get(slice.sourceOffsets.ends, Num.decrement(Num.sum(slice.normalizedStart, slice.normalizedLength))),
    start: A.get(slice.sourceOffsets.starts, slice.normalizedStart)
  }).pipe(O.map(({ end, start }) => matchedText({ start, text: Str.slice(start, end)(slice.sourceText) })))

const findLesser = (search: {
  readonly normalizedSource: NormalizedSourceOffsets
  readonly sourceText: string
  readonly query: string
}): UniqueMatchSearch => {
  const normalizedQuery = lower(search.query)
  return findUniqueMatch({
    sourceText: search.normalizedSource.text,
    query: normalizedQuery,
    matchAt: (normalizedStart) =>
      matchedTextFromOffsets({
        sourceOffsets: search.normalizedSource,
        sourceText: search.sourceText,
        normalizedStart,
        normalizedLength: Str.length(normalizedQuery)
      })
  })
}

const spendMinimalFoldTransition = (budget: MinimalFoldBudget): boolean => {
  if (MutableRef.get(budget) <= 0) return false
  MutableRef.decrement(budget)
  return true
}

const isHyphenToken = (token: MinimalFoldToken): boolean =>
  token.optionalHyphen || Eq.equals(token.encoded, MINIMAL_FOLD_HYPHEN)

const sourceTokenMatches = (pair: { readonly source: MinimalFoldToken; readonly query: MinimalFoldToken }): boolean =>
  isHyphenToken(pair.query) ? isHyphenToken(pair.source) : Eq.equals(pair.source.encoded, pair.query.encoded)

type MinimalFoldState = readonly [queryIndex: number, sourceIndex: number]

const minimalFoldTransitions = (step: {
  readonly queryIndex: number
  readonly sourceIndex: number
  readonly queryToken: MinimalFoldToken
  readonly sourceToken: O.Option<MinimalFoldToken>
  readonly allOptional: boolean
}): ReadonlyArray<MinimalFoldState> => {
  const { allOptional, queryIndex, queryToken, sourceIndex, sourceToken } = step
  const transitions: Array<MinimalFoldState> = []
  if (queryToken.optionalHyphen && !allOptional) transitions.push([Num.increment(queryIndex), sourceIndex])
  if (queryIndex > 0 && O.exists(sourceToken, (token) => token.optionalHyphen)) {
    transitions.push([queryIndex, Num.increment(sourceIndex)])
  }
  if (O.exists(sourceToken, (token) => sourceTokenMatches({ source: token, query: queryToken }))) {
    transitions.push([Num.increment(queryIndex), Num.increment(sourceIndex)])
  }
  return transitions
}

// Spends the budget one transition at a time and keeps the transitions it paid for, in order.
const affordableTransitions = (step: {
  readonly transitions: ReadonlyArray<MinimalFoldState>
  readonly budget: MinimalFoldBudget
}): ReadonlyArray<MinimalFoldState> => A.takeWhile(step.transitions, () => spendMinimalFoldTransition(step.budget))

interface MinimalFoldStartSearch {
  readonly exhausted: boolean
  readonly matches: ReadonlyArray<MatchedText>
}

interface MinimalFoldQuery {
  readonly normalizedSource: MinimalFoldSourceOffsets
  readonly sourceText: string
  readonly queryTokens: ReadonlyArray<MinimalFoldToken>
  readonly allOptional: boolean
  readonly budget: MinimalFoldBudget
}

// The search is a hot scan over every source token, so it walks a plain work list instead of allocating per step.
const findMinimalFoldAtStart = (search: MinimalFoldQuery & { readonly start: number }): MinimalFoldStartSearch => {
  const { allOptional, budget, normalizedSource, queryTokens, sourceText, start } = search
  const pending: Array<MinimalFoldState> = [[0, start]]
  const visited = MutableHashSet.empty<number>()
  const matches: Array<MatchedText> = []
  const sourceLength = A.length(normalizedSource.tokens)
  const queryLength = A.length(queryTokens)
  for (let next = O.fromUndefinedOr(pending.pop()); O.isSome(next); next = O.fromUndefinedOr(pending.pop())) {
    const [queryIndex, sourceIndex] = next.value
    const stateKey = Num.sum(Num.multiply(queryIndex, Num.increment(sourceLength)), sourceIndex)
    if (MutableHashSet.has(visited, stateKey)) continue
    MutableHashSet.add(visited, stateKey)
    if (queryIndex === queryLength) {
      const found = matchedTextFromOffsets({
        sourceOffsets: normalizedSource,
        sourceText,
        normalizedStart: start,
        normalizedLength: Num.subtract(sourceIndex, start)
      })
      matches.push(...A.fromOption(found))
      continue
    }
    const transitions = minimalFoldTransitions({
      queryIndex,
      sourceIndex,
      queryToken: A.getUnsafe(queryTokens, queryIndex),
      sourceToken: A.get(normalizedSource.tokens, sourceIndex),
      allOptional
    })
    const affordable = affordableTransitions({ transitions, budget })
    pending.push(...affordable)
    if (A.length(affordable) < A.length(transitions)) return { exhausted: true, matches }
  }
  return { exhausted: false, matches }
}

interface MinimalFoldMerge {
  readonly ambiguous: boolean
  readonly exhausted: boolean
  readonly matches: ReadonlyArray<MatchedText>
}

const mergeMinimalFoldStartMatches = (merge: {
  readonly matches: ReadonlyArray<MatchedText>
  readonly startSearch: MinimalFoldStartSearch
}): MinimalFoldMerge => {
  const matches = A.isReadonlyArrayEmpty(merge.startSearch.matches)
    ? merge.matches
    : A.appendAll(merge.matches, merge.startSearch.matches)
  return A.length(matches) > 1
    ? { ambiguous: true, exhausted: false, matches }
    : { ambiguous: false, exhausted: merge.startSearch.exhausted, matches }
}

const findMinimalFold = (search: {
  readonly normalizedSource: MinimalFoldSourceOffsets
  readonly sourceText: string
  readonly query: string
  readonly budget: MinimalFoldBudget
}): MinimalFoldMatchSearch => {
  const rawQueryTokens = minimalFoldTokens(search.query)
  const allOptional =
    A.isReadonlyArrayNonEmpty(rawQueryTokens) && A.every(rawQueryTokens, (token) => token.optionalHyphen)
  const query: MinimalFoldQuery = {
    normalizedSource: search.normalizedSource,
    sourceText: search.sourceText,
    queryTokens: allOptional ? A.take(rawQueryTokens, 1) : rawQueryTokens,
    allOptional,
    budget: search.budget
  }
  const matches = MutableRef.make<ReadonlyArray<MatchedText>>([])
  const sourceLength = A.length(search.normalizedSource.tokens)
  for (let start = 0; start < sourceLength; start = Num.increment(start)) {
    const merged = mergeMinimalFoldStartMatches({
      matches: MutableRef.get(matches),
      startSearch: findMinimalFoldAtStart({ ...query, start })
    })
    if (merged.exhausted) return { ...noMatch, exhausted: true }
    if (merged.ambiguous) return { ambiguous: true, exhausted: false, match: O.none() }
    MutableRef.set(matches, merged.matches)
  }
  return { ambiguous: false, exhausted: false, match: matches.pipe(MutableRef.get, A.head) }
}

const toCodePoints = A.fromIterable<string>

const levenshtein = (pair: { readonly left: ReadonlyArray<string>; readonly right: ReadonlyArray<string> }): number => {
  const initial = A.makeBy(Num.increment(A.length(pair.right)), identity)
  const final = A.reduce(pair.left, initial, (previous, leftPoint, leftIndex) => {
    const currentStart = Num.increment(leftIndex)
    const [, currentTail] = A.mapAccum(
      pair.right,
      currentStart,
      (leftDistance, rightPoint, rightIndex): readonly [number, number] => {
        const diagonal = A.getUnsafe(previous, rightIndex)
        const above = A.getUnsafe(previous, Num.increment(rightIndex))
        const distance = Eq.equals(leftPoint, rightPoint)
          ? diagonal
          : Num.increment(Num.min(diagonal, Num.min(leftDistance, above)))
        return [distance, distance]
      }
    )
    return A.prepend(currentTail, currentStart)
  })
  return A.getUnsafe(final, A.length(pair.right))
}

const similarity = (pair: { readonly left: string; readonly right: string }): UnitInterval => {
  const left = toCodePoints(lower(pair.left))
  const right = toCodePoints(lower(pair.right))
  const denominator = Num.max(A.length(left), Num.max(A.length(right), 1))
  return UnitInterval.make(Num.subtract(1, Num.divideUnsafe(levenshtein({ left, right }), denominator)))
}

const wordsWithOffsets: (sourceText: string) => ReadonlyArray<readonly [number, number]> = flow(
  Str.matchAll(/\S+/gu),
  A.fromIterable,
  A.flatMap((match) =>
    O.all({ word: A.head(match), start: O.fromUndefinedOr(match.index) }).pipe(
      O.map(({ start, word }): readonly [number, number] => [start, Num.sum(start, Str.length(word))]),
      A.fromOption
    )
  )
)

const fuzzyAllowed = (search: { readonly sourceText: string; readonly query: string; readonly threshold: number }) =>
  !Num.Equivalence(search.threshold, 1) &&
  Str.length(search.sourceText) <= MAX_FUZZY_SOURCE_LENGTH &&
  Str.length(search.query) <= MAX_FUZZY_QUERY_LENGTH

const findFuzzy = (search: {
  readonly sourceText: string
  readonly query: string
  readonly threshold: UnitInterval
}): O.Option<MatchedText> => {
  if (!fuzzyAllowed(search)) return O.none()
  // A candidate's text is never blank, so its words are its whitespace-separated runs.
  const queryWordCount = A.length(wordsWithOffsets(search.query))
  const words = wordsWithOffsets(search.sourceText)
  if (A.length(words) < queryWordCount) return O.none()
  const windows = A.makeBy(Num.increment(Num.subtract(A.length(words), queryWordCount)), (index): ScoredMatch => {
    const [start] = A.getUnsafe(words, index)
    const [, end] = A.getUnsafe(words, Num.decrement(Num.sum(index, queryWordCount)))
    const windowText = Str.slice(start, end)(search.sourceText)
    return [S.Natural.make(start), windowText, similarity({ left: windowText, right: search.query })]
  })
  const scored = A.filter(windows, ([, , score]) => Num.isGreaterThanOrEqualTo(score, search.threshold))
  return A.reduce(scored, O.none<ScoredMatch>(), (currentBest, candidate) =>
    currentBest.pipe(
      O.filter((current) => Num.isGreaterThanOrEqualTo(current[2], candidate[2])),
      O.orElse(() => O.some(candidate))
    )
  ).pipe(O.map(([start, text]) => matchedText({ start, text })))
}

const prepareAlignmentSource = (source: AlignmentSource): PreparedAlignmentSource => ({
  lesser: lowerWithSourceOffsets(source.sourceText),
  minimalFold: minimalFoldWithSourceOffsets(source.sourceText),
  source
})

const bestAlignedMatch = (search: {
  readonly prepared: PreparedAlignmentSource
  readonly query: string
  readonly budget: MinimalFoldBudget
}): O.Option<AlignedMatch> => {
  const { budget, prepared, query } = search
  const sourceText = prepared.source.sourceText
  const exact = findExact({ sourceText, query })
  const lesser = findLesser({ normalizedSource: prepared.lesser, sourceText, query })
  const minimalFold = findMinimalFold({ normalizedSource: prepared.minimalFold, sourceText, query, budget })
  if (minimalFold.exhausted || minimalFold.ambiguous) return O.none()
  return exact.match.pipe(
    O.map(alignedAs("MatchExact")),
    O.orElse(() => O.map(lesser.match, alignedAs("MatchLesser"))),
    O.orElse(() => O.map(minimalFold.match, alignedAs("MatchMinimalFold"))),
    O.orElse(() =>
      O.map(findFuzzy({ sourceText, query, threshold: prepared.source.fuzzyThreshold }), alignedAs("MatchFuzzy"))
    )
  )
}

const groundAligned = (aligned: {
  readonly candidate: ExtractionCandidate
  readonly match: AlignedMatch
}): GroundedExtraction => {
  const [status, start, text] = aligned.match
  const fields = { ...candidateFields(aligned.candidate), anchor: spanFromMatch([start, text]) }
  return Match.value(status).pipe(
    Match.when("MatchExact", () => GroundedExtraction.cases.MatchExact.make(fields)),
    Match.when("MatchLesser", () => GroundedExtraction.cases.MatchLesser.make(fields)),
    Match.when("MatchMinimalFold", () => GroundedExtraction.cases.MatchMinimalFold.make(fields)),
    Match.when("MatchFuzzy", () => GroundedExtraction.cases.MatchFuzzy.make(fields)),
    Match.exhaustive
  )
}

const alignPreparedCandidate = (alignment: {
  readonly prepared: PreparedAlignmentSource
  readonly candidate: ExtractionCandidate
  readonly budget: MinimalFoldBudget
}): GroundedExtraction =>
  bestAlignedMatch({ ...alignment, query: alignment.candidate.text }).pipe(
    O.match({
      onNone: () => GroundedExtraction.cases.Unaligned.make(candidateFields(alignment.candidate)),
      onSome: (match) => groundAligned({ candidate: alignment.candidate, match })
    })
  )

/**
 * Align one extraction candidate against an alignment source.
 *
 * **Details**
 *
 * Tiers are tried in order: exact, case-insensitive, minimal fold (case,
 * whitespace and end-of-line hyphens), then bounded fuzzy. A match that occurs
 * twice is ambiguous and grounds as `Unaligned`.
 *
 * @category converting
 */
export const alignCandidate: {
  /**
   * Data-last: the source first, giving a function over the candidate.
   *
   * **Details**
   *
   * A batch maps as `A.map(candidates, alignCandidate(source))`.
   *
   * **Example** (Align a candidate in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { AlignmentSource } from "@beep/langextract/Alignment/AlignmentModel"
   * import { alignCandidate } from "@beep/langextract/Alignment/AlignmentBehavior"
   * import { ExtractionCandidate } from "@beep/langextract/Extraction/ExtractionModel"
   *
   * const source = AlignmentSource.make({ sourceText: "Ada Lovelace wrote notes." })
   * const candidate = ExtractionCandidate.make({ label: "person", text: "Ada Lovelace" })
   * pipe(candidate, alignCandidate(source)).alignmentStatus // => "MatchExact"
   * ```
   */
  (source: AlignmentSource): (candidate: ExtractionCandidate) => GroundedExtraction
  /**
   * Data-first: the candidate and the source in one call.
   *
   * **Example** (Align a candidate directly)
   *
   * ```ts
   * import { AlignmentSource } from "@beep/langextract/Alignment/AlignmentModel"
   * import { alignCandidate } from "@beep/langextract/Alignment/AlignmentBehavior"
   * import { ExtractionCandidate } from "@beep/langextract/Extraction/ExtractionModel"
   *
   * const source = AlignmentSource.make({ sourceText: "Ada Lovelace wrote notes." })
   * const candidate = ExtractionCandidate.make({ label: "person", text: "ada lovelace" })
   * alignCandidate(candidate, source).alignmentStatus // => "MatchLesser"
   * ```
   */
  (candidate: ExtractionCandidate, source: AlignmentSource): GroundedExtraction
} = dual(2, (candidate: ExtractionCandidate, source: AlignmentSource): GroundedExtraction =>
  alignPreparedCandidate({
    prepared: prepareAlignmentSource(source),
    candidate,
    budget: MutableRef.make(MAX_MINIMAL_FOLD_TRANSITIONS)
  })
)

/**
 * Align a candidate batch, honoring the source's resolved extraction cap.
 *
 * **Details**
 *
 * The source resolves its default cap at schema construction time, so this
 * behavior only applies the already-total `maxExtractions` value. One
 * minimal-fold work budget is shared by the whole batch.
 *
 * @category converting
 */
export const alignCandidates: {
  /**
   * Data-last: the source first, giving a function over the batch.
   *
   * **Example** (Align a batch in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { AlignmentSource } from "@beep/langextract/Alignment/AlignmentModel"
   * import { alignCandidates } from "@beep/langextract/Alignment/AlignmentBehavior"
   * import { ExtractionCandidate } from "@beep/langextract/Extraction/ExtractionModel"
   *
   * const source = AlignmentSource.make({ sourceText: "Ada Lovelace wrote notes." })
   * const candidates = [ExtractionCandidate.make({ label: "person", text: "Ada Lovelace" })]
   * A.length(pipe(candidates, alignCandidates(source))) // => 1
   * ```
   */
  (source: AlignmentSource): (candidates: ReadonlyArray<ExtractionCandidate>) => ReadonlyArray<GroundedExtraction>
  /**
   * Data-first: the batch and the source in one call.
   *
   * **Example** (Align a batch directly)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { AlignmentSource } from "@beep/langextract/Alignment/AlignmentModel"
   * import { alignCandidates } from "@beep/langextract/Alignment/AlignmentBehavior"
   * import { ExtractionCandidate } from "@beep/langextract/Extraction/ExtractionModel"
   *
   * const source = AlignmentSource.make({ sourceText: "Ada Lovelace wrote notes." })
   * const candidates = [ExtractionCandidate.make({ label: "person", text: "Ada Lovelace" })]
   * A.length(alignCandidates(candidates, source)) // => 1
   * ```
   */
  (candidates: ReadonlyArray<ExtractionCandidate>, source: AlignmentSource): ReadonlyArray<GroundedExtraction>
} = dual(
  2,
  (candidates: ReadonlyArray<ExtractionCandidate>, source: AlignmentSource): ReadonlyArray<GroundedExtraction> =>
    A.match(A.take(candidates, source.maxExtractions), {
      onEmpty: A.empty,
      onNonEmpty: (cappedCandidates) => {
        const prepared = prepareAlignmentSource(source)
        const budget = MutableRef.make(MAX_MINIMAL_FOLD_TRANSITIONS)
        return A.map(cappedCandidates, (candidate) => alignPreparedCandidate({ prepared, candidate, budget }))
      }
    })
)
