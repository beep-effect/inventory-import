/**
 * Strict locator-to-raw-source mapping and the verified-span attempt history built on it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { TextAnchor, isUtf16Boundary } from "@beep/text/TextAnchor"
import type { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
import {
  VerifySourceTextIdentityInput,
  VerifyTextAnchorAgainstVerifiedSourceInput,
  toTextAnchorVerificationReceipt,
  verifySourceTextIdentity,
  verifyTextAnchorAgainstVerifiedSource
} from "@beep/text/VerifiedTextAnchor"

import { MAX_EXTRACTION_CANDIDATES } from "../Extraction/ExtractionConfig.data.ts"
import type { GroundedExtraction } from "../Extraction/ExtractionModel.schema.ts"
import { VerifiedSpanError } from "./VerifiedSpan.errors.ts"
import {
  MAX_LOCATOR_LENGTH,
  MAX_SOURCE_TEXT_LENGTH,
  VERIFIED_SPAN_NORMALIZATION_VERSION
} from "./VerifiedSpanConfig.data.ts"
import type {
  BeginVerifiedSpanHistoryInput,
  ContinueVerifiedSpanHistoryInput,
  RawTextChunk,
  VerifiedSpanAttemptId
} from "./VerifiedSpanModel.schema.ts"
import {
  VerifiedSpanAttemptFailure,
  VerifiedSpanAttemptFailureReason,
  VerifiedSpanAttemptKind,
  VerifiedSpanAttemptOutcome,
  VerifiedSpanAttemptRecord,
  VerifiedSpanCandidateAnchorReceipt,
  VerifiedSpanHistory
} from "./VerifiedSpanModel.schema.ts"
import type { NormalizedTextWithRawOffsets } from "./VerifiedSpanNormalization.ts"
import { normalizeTextLocator, normalizeWithRawOffsets } from "./VerifiedSpanNormalization.ts"

const sourceTextIdentityEquivalence = S.toEquivalence(SourceTextIdentity)

const isBlank = (text: string): boolean => !/\S/u.test(text)

type ReconstructionState = readonly [expectedStart: number, parts: Chunk.Chunk<string>]

const reconstructionInitial = (): ReconstructionState => [0, Chunk.empty()]

const nextMatchedLength = (step: {
  readonly locator: string
  readonly table: ReadonlyArray<number>
  readonly matchedLength: number
  readonly unit: string | undefined
}): number => {
  const { locator, table, unit } = step
  let length = step.matchedLength
  while (length > 0 && locator[length] !== unit) {
    length = A.getUnsafe(table, length - 1)
  }
  return locator[length] === unit ? length + 1 : 0
}

const prefixTable = (locator: string): ReadonlyArray<number> => {
  const table: Array<number> = [0]
  let matchedLength = 0
  for (let index = 1; index < Str.length(locator); index++) {
    matchedLength = nextMatchedLength({ locator, table, matchedLength, unit: locator[index] })
    table.push(matchedLength)
  }
  return table
}

const MATCHES_THAT_PROVE_AMBIGUITY = 2

const firstAcceptedMatches = <Match>(search: {
  readonly text: string
  readonly locator: string
  readonly admits: (start: number) => boolean
  readonly anchor: (start: number) => O.Option<Match>
}): ReadonlyArray<Match> => {
  const { admits, anchor, locator, text } = search
  const locatorLength = Str.length(locator)
  const table = prefixTable(locator)
  const retainedLength = A.getUnsafe(table, locatorLength - 1)
  const accepted: Array<Match> = []
  const textLength = Str.length(text)
  let matchedLength = 0
  for (let index = 0; index < textLength && accepted.length < MATCHES_THAT_PROVE_AMBIGUITY; index++) {
    matchedLength = nextMatchedLength({ locator, table, matchedLength, unit: text[index] })
    if (matchedLength === locatorLength) {
      matchedLength = retainedLength
      const start = index - locatorLength + 1
      if (admits(start)) {
        const found = anchor(start)
        if (O.isSome(found)) {
          accepted.push(found.value)
        }
      }
    }
  }
  return accepted
}

interface RawRange {
  readonly sourceText: string
  readonly startChar: number
  readonly endChar: number
}

const rawAnchor = ({ endChar, sourceText, startChar }: RawRange): O.Option<TextAnchor> =>
  isUtf16Boundary(sourceText, startChar) && isUtf16Boundary(sourceText, endChar)
    ? TextAnchor.makeOption({
        endChar: S.Natural.make(endChar),
        quote: Str.slice(startChar, endChar)(sourceText),
        startChar: S.Natural.make(startChar)
      })
    : O.none()

const admitsEveryStart = (): boolean => true

interface LocatorSearch {
  readonly sourceText: string
  readonly locator: string
}

const exactRawMatches = ({ locator, sourceText }: LocatorSearch): ReadonlyArray<TextAnchor> =>
  firstAcceptedMatches({
    text: sourceText,
    locator,
    admits: admitsEveryStart,
    anchor: (startChar) => rawAnchor({ sourceText, startChar, endChar: startChar + Str.length(locator) })
  })

const alignsWithRawClusters =
  (alignment: { readonly normalizedSource: NormalizedTextWithRawOffsets; readonly locatorLength: number }) =>
  (normalizedStart: number): boolean => {
    const { ends, starts } = alignment.normalizedSource
    const normalizedEnd = normalizedStart + alignment.locatorLength
    const startsAtClusterStart = starts[normalizedStart - 1] !== starts[normalizedStart]
    const endsAtClusterEnd = ends[normalizedEnd] !== ends[normalizedEnd - 1]
    return startsAtClusterStart && endsAtClusterEnd
  }

interface NormalizedSearch {
  readonly sourceText: string
  readonly normalizedSource: NormalizedTextWithRawOffsets
  readonly normalizedLocator: string
}

const normalizedRawAnchor = (search: NormalizedSearch & { readonly normalizedStart: number }): O.Option<TextAnchor> =>
  O.all([
    A.get(search.normalizedSource.starts, search.normalizedStart),
    A.get(search.normalizedSource.ends, search.normalizedStart + Str.length(search.normalizedLocator) - 1)
  ]).pipe(
    O.flatMap(([startChar, endChar]) => rawAnchor({ sourceText: search.sourceText, startChar, endChar })),
    O.filter((anchor) => Eq.equals(normalizeTextLocator(anchor.quote), search.normalizedLocator))
  )

const normalizedRawMatches = (search: NormalizedSearch): ReadonlyArray<TextAnchor> =>
  firstAcceptedMatches({
    text: search.normalizedSource.text,
    locator: search.normalizedLocator,
    admits: alignsWithRawClusters({
      normalizedSource: search.normalizedSource,
      locatorLength: Str.length(search.normalizedLocator)
    }),
    anchor: (normalizedStart) => normalizedRawAnchor({ ...search, normalizedStart })
  })

type PreparedNormalizedSource = () => NormalizedTextWithRawOffsets

const preparedNormalizedSource = (sourceText: string): PreparedNormalizedSource => {
  let prepared: NormalizedTextWithRawOffsets | undefined
  return () => {
    if (P.isNotUndefined(prepared)) {
      return prepared
    }
    const normalized = normalizeWithRawOffsets(sourceText)
    prepared = normalized
    return normalized
  }
}

interface PreparedSearch extends LocatorSearch {
  readonly normalizedSource: PreparedNormalizedSource
}

const findRawMatches = ({ locator, normalizedSource, sourceText }: PreparedSearch): ReadonlyArray<TextAnchor> => {
  const exactMatches = exactRawMatches({ sourceText, locator })
  if (A.length(exactMatches) > 1) {
    return exactMatches
  }
  const additionalNormalizedMatches = A.filter(
    normalizedRawMatches({
      sourceText,
      normalizedSource: normalizedSource(),
      normalizedLocator: normalizeTextLocator(locator)
    }),
    (normalized) =>
      !A.some(exactMatches, (exact) => normalized.startChar <= exact.startChar && normalized.endChar >= exact.endChar)
  )
  return A.take(A.appendAll(exactMatches, additionalNormalizedMatches), 2)
}

const locatePreparedRawText = Effect.fnUntraced(function* (
  search: PreparedSearch
): Effect.fn.Return<TextAnchor, VerifiedSpanError> {
  if (isBlank(search.locator)) {
    return yield* VerifiedSpanError.fromReason("AbsentText")
  }
  if (Str.length(search.locator) > MAX_LOCATOR_LENGTH) {
    return yield* VerifiedSpanError.fromReason("LimitExceeded")
  }
  const matches = findRawMatches(search)
  if (A.length(matches) > 1) {
    return yield* VerifiedSpanError.fromReason("Ambiguous")
  }
  return yield* Effect.fromOption(A.head(matches), () => VerifiedSpanError.fromReason("NotFound"))
})

/**
 * Locates one exact raw-source slice for a locator, through an exact match first and the normalized text second.
 *
 * **Details**
 *
 * The result is always a slice of the raw source, never normalized text. Empty or over-long text fails as
 * `AbsentText` or `LimitExceeded`; a locator found nowhere fails as `NotFound`, and one found twice as `Ambiguous`.
 *
 * @category programs
 */
export const locateRawText: {
  /**
   * Data-last: the locator first, giving a function over the source text.
   *
   * **Example** (Locate a quote in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import { locateRawText } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
   *
   * const anchor = Effect.runSync(pipe("The court wrote “Affirmed.”", locateRawText('"Affirmed."')))
   * anchor.quote // => "“Affirmed.”"
   * ```
   */
  (locator: string): (sourceText: string) => Effect.Effect<TextAnchor, VerifiedSpanError>
  /**
   * Data-first: the source text and the locator in one call.
   *
   * **Example** (Locate an exact quote)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { locateRawText } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
   *
   * const anchor = Effect.runSync(locateRawText("alpha beta", "beta"))
   * anchor.startChar // => 6
   * ```
   */
  (sourceText: string, locator: string): Effect.Effect<TextAnchor, VerifiedSpanError>
} = dual(
  2,
  Effect.fn("VerifiedSpan.locateRawText")(function* (
    sourceText: string,
    locator: string
  ): Effect.fn.Return<TextAnchor, VerifiedSpanError> {
    if (Str.isEmpty(sourceText)) {
      return yield* VerifiedSpanError.fromReason("AbsentText")
    }
    if (Str.length(sourceText) > MAX_SOURCE_TEXT_LENGTH) {
      return yield* VerifiedSpanError.fromReason("LimitExceeded")
    }
    return yield* locatePreparedRawText({ sourceText, locator, normalizedSource: preparedNormalizedSource(sourceText) })
  })
)

/**
 * Rebuilds the raw source text from contiguous chunks.
 *
 * **Details**
 *
 * Each chunk must start where the previous one ended. A gap, an overlap or an empty chunk fails as `MalformedSource`;
 * no chunks fail as `AbsentText`, and a total past the source bound as `LimitExceeded`.
 *
 * **Example** (Join two chunks)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { reconstructSourceText } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
 * import { RawTextChunk } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * const text = Effect.runSync(
 *   reconstructSourceText([
 *     RawTextChunk.make({ startChar: S.Natural.make(0), text: "alpha " }),
 *     RawTextChunk.make({ startChar: S.Natural.make(6), text: "beta" })
 *   ])
 * )
 * text // => "alpha beta"
 * ```
 *
 * @category programs
 */
export const reconstructSourceText = Effect.fn("VerifiedSpan.reconstructSourceText")(function* (
  chunks: ReadonlyArray<RawTextChunk>
): Effect.fn.Return<string, VerifiedSpanError> {
  if (A.isReadonlyArrayEmpty(chunks)) {
    return yield* VerifiedSpanError.fromReason("AbsentText")
  }
  const [, parts] = yield* Effect.reduce(
    chunks,
    reconstructionInitial(),
    ([expectedStart, collected], chunk): Effect.Effect<ReconstructionState, VerifiedSpanError> => {
      if (!Eq.equals(chunk.startChar, expectedStart) || Str.isEmpty(chunk.text)) {
        return Effect.fail(VerifiedSpanError.fromReason("MalformedSource"))
      }
      const nextStart = expectedStart + Str.length(chunk.text)
      return nextStart > MAX_SOURCE_TEXT_LENGTH
        ? Effect.fail(VerifiedSpanError.fromReason("LimitExceeded"))
        : Effect.succeed([nextStart, Chunk.append(collected, chunk.text)])
    }
  )
  return A.join(Chunk.toReadonlyArray(parts), "")
})

/**
 * Locates one exact raw-source slice for every grounded extraction, in order.
 *
 * **Details**
 *
 * The source is normalized at most once for the whole batch. A candidate that cannot be located fails the batch with
 * its index; an empty batch succeeds with no anchors.
 *
 * @category programs
 */
export const locateGroundedExtractions: {
  /**
   * Data-last: the source text first, giving a function over the batch.
   *
   * **Example** (Locate a batch in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import { locateGroundedExtractions } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
   *
   * Effect.runSync(pipe([], locateGroundedExtractions("alpha beta"))).length // => 0
   * ```
   */
  (
    sourceText: string
  ): (extractions: ReadonlyArray<GroundedExtraction>) => Effect.Effect<ReadonlyArray<TextAnchor>, VerifiedSpanError>
  /**
   * Data-first: the batch and the source text in one call.
   *
   * **Example** (Locate an empty batch)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { locateGroundedExtractions } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
   *
   * Effect.runSync(locateGroundedExtractions([], "alpha beta")).length // => 0
   * ```
   */
  (
    extractions: ReadonlyArray<GroundedExtraction>,
    sourceText: string
  ): Effect.Effect<ReadonlyArray<TextAnchor>, VerifiedSpanError>
} = dual(
  2,
  Effect.fn("VerifiedSpan.locateGroundedExtractions")(function* (
    extractions: ReadonlyArray<GroundedExtraction>,
    sourceText: string
  ): Effect.fn.Return<ReadonlyArray<TextAnchor>, VerifiedSpanError> {
    if (A.length(extractions) > MAX_EXTRACTION_CANDIDATES) {
      return yield* VerifiedSpanError.fromReason("LimitExceeded")
    }
    if (A.isReadonlyArrayEmpty(extractions)) {
      return []
    }
    if (Str.isEmpty(sourceText)) {
      return yield* VerifiedSpanError.fromReason("AbsentText")
    }
    if (Str.length(sourceText) > MAX_SOURCE_TEXT_LENGTH) {
      return yield* VerifiedSpanError.fromReason("LimitExceeded")
    }
    const normalizedSource = preparedNormalizedSource(sourceText)
    return yield* Effect.forEach(
      extractions,
      (extraction, index) =>
        locatePreparedRawText({ sourceText, normalizedSource, locator: extraction.text }).pipe(
          Effect.mapError((error) =>
            VerifiedSpanError.make({
              candidateIndex: S.Natural.makeOption(index),
              message: error.message,
              reason: error.reason
            })
          )
        ),
      { concurrency: 1 }
    )
  })
)

const failedAttemptOutcome = (failure: VerifiedSpanAttemptFailure): VerifiedSpanAttemptOutcome =>
  VerifiedSpanAttemptOutcome.cases.Failed.make({ failure })

const verifiedAttemptOutcome = (
  receipts: ReadonlyArray<VerifiedSpanCandidateAnchorReceipt>
): VerifiedSpanAttemptOutcome =>
  A.match(receipts, {
    onEmpty: () =>
      failedAttemptOutcome(
        VerifiedSpanAttemptFailure.make({ candidateIndex: O.none(), reason: "InvalidAnchor", stage: "Anchor" })
      ),
    onNonEmpty: (anchors) => VerifiedSpanAttemptOutcome.cases.Verified.make({ anchors })
  })

type AttemptRunInput = BeginVerifiedSpanHistoryInput | ContinueVerifiedSpanHistoryInput

interface AttemptPlan {
  readonly input: AttemptRunInput
  readonly expectedSource: SourceTextIdentity
  readonly matterRef: string
  readonly kind: VerifiedSpanAttemptKind
  readonly previousAttemptId: O.Option<VerifiedSpanAttemptId>
}

const attemptRecord = (
  plan: AttemptPlan & { readonly outcome: VerifiedSpanAttemptOutcome }
): VerifiedSpanAttemptRecord =>
  VerifiedSpanAttemptRecord.make({
    attemptId: plan.input.attemptId,
    attemptedAt: plan.input.attemptedAt,
    candidates: plan.input.candidates,
    engine: plan.input.engine,
    expectedSource: plan.expectedSource,
    kind: plan.kind,
    matterRef: plan.matterRef,
    normalizationVersion: VERIFIED_SPAN_NORMALIZATION_VERSION,
    outcome: plan.outcome,
    previousAttemptId: plan.previousAttemptId,
    source: plan.input.source
  })

const verifyLocatedAnchors = (located: {
  readonly verifiedSource: VerifiedSourceText
  readonly anchors: ReadonlyArray<TextAnchor>
}): Effect.Effect<VerifiedSpanAttemptOutcome> =>
  Effect.forEach(
    located.anchors,
    (anchor, index) =>
      verifyTextAnchorAgainstVerifiedSource(
        VerifyTextAnchorAgainstVerifiedSourceInput.make({ anchor, verifiedSource: located.verifiedSource })
      ).pipe(
        Effect.mapBoth({
          onFailure: (error) =>
            VerifiedSpanAttemptFailure.make({
              candidateIndex: S.Natural.makeOption(index),
              reason: error.reason,
              stage: "Anchor"
            }),
          onSuccess: (verified) =>
            VerifiedSpanCandidateAnchorReceipt.make({
              candidateIndex: S.Natural.make(index),
              receipt: toTextAnchorVerificationReceipt(verified)
            })
        })
      ),
    { concurrency: 1 }
  ).pipe(
    Effect.match({
      onFailure: failedAttemptOutcome,
      onSuccess: verifiedAttemptOutcome
    })
  )

const locateAttemptOutcome = (located: {
  readonly input: AttemptRunInput
  readonly verifiedSource: VerifiedSourceText
}): Effect.Effect<VerifiedSpanAttemptOutcome> =>
  locateGroundedExtractions(located.input.candidates, located.input.sourceText).pipe(
    Effect.matchEffect({
      onFailure: (error) =>
        Effect.succeed(
          failedAttemptOutcome(
            VerifiedSpanAttemptFailure.make({
              candidateIndex: error.candidateIndex,
              reason: error.reason,
              stage: "Location"
            })
          )
        ),
      onSuccess: (anchors) => verifyLocatedAnchors({ verifiedSource: located.verifiedSource, anchors })
    })
  )

const sourceFailure = (reason: VerifiedSpanAttemptFailureReason): VerifiedSpanAttemptOutcome =>
  failedAttemptOutcome(VerifiedSpanAttemptFailure.make({ candidateIndex: O.none(), reason, stage: "Source" }))

const sourceIdentityMatchesMatter = ({ expectedSource, input, matterRef }: AttemptPlan): boolean =>
  Eq.equals(matterRef, expectedSource.scopeRef) && Eq.equals(matterRef, input.source.scopeRef)

const usesSupportedNormalization = ({ expectedSource, input }: AttemptPlan): boolean =>
  Eq.equals(expectedSource.normalizationVersion, VERIFIED_SPAN_NORMALIZATION_VERSION) &&
  Eq.equals(input.source.normalizationVersion, VERIFIED_SPAN_NORMALIZATION_VERSION)

const runAttempt = Effect.fnUntraced(function* (
  plan: AttemptPlan
): Effect.fn.Return<VerifiedSpanAttemptRecord, never, Digest.Digest> {
  if (!sourceIdentityMatchesMatter(plan)) {
    return attemptRecord({ ...plan, outcome: sourceFailure("CrossScope") })
  }
  if (!usesSupportedNormalization(plan)) {
    return attemptRecord({ ...plan, outcome: sourceFailure("NormalizationVersionMismatch") })
  }
  const { expectedSource, input } = plan
  const outcome = yield* verifySourceTextIdentity(
    VerifySourceTextIdentityInput.make({ expectedSource, source: input.source, sourceText: input.sourceText })
  ).pipe(
    Effect.matchEffect({
      onFailure: (error) => Effect.succeed(sourceFailure(error.reason)),
      onSuccess: (verifiedSource) =>
        A.match(input.candidates, {
          onEmpty: () => Effect.succeed(VerifiedSpanAttemptOutcome.cases.NoCandidates.make({})),
          onNonEmpty: () => locateAttemptOutcome({ input, verifiedSource })
        })
    })
  )
  return attemptRecord({ ...plan, outcome })
})

interface HistoryStep {
  readonly history: VerifiedSpanHistory
  readonly attempt: VerifiedSpanAttemptRecord
}

const appendHistoryAttempt = ({ attempt, history }: HistoryStep): VerifiedSpanHistory =>
  VerifiedSpanHistory.make({ attempts: A.append(history.attempts, attempt) })

const containsAttemptId = (search: {
  readonly history: VerifiedSpanHistory
  readonly attemptId: VerifiedSpanAttemptId
}): boolean => A.some(search.history.attempts, (attempt) => Eq.equals(attempt.attemptId, search.attemptId))

const isStaleSourceFailure = (outcome: VerifiedSpanAttemptOutcome): boolean =>
  VerifiedSpanAttemptOutcome.match(outcome, {
    Failed: ({ failure }) => VerifiedSpanAttemptFailureReason.is.StaleSource(failure.reason),
    NoCandidates: () => false,
    Verified: () => false
  })

/**
 * Starts a verified-span history with one verification attempt.
 *
 * **Details**
 *
 * The attempt never fails: a source in another matter, an unsupported normalization version, drifted source text or a
 * candidate that cannot be located is kept as a typed failed outcome, and an empty batch as a no-candidates outcome.
 *
 * **Example** (Start a history)
 *
 * ```ts
 * import type { BeginVerifiedSpanHistoryInput } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 * import { beginVerifiedSpanHistory } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
 *
 * const begin = (input: BeginVerifiedSpanHistoryInput) => beginVerifiedSpanHistory(input)
 * typeof begin // => "function"
 * ```
 *
 * @category programs
 */
export const beginVerifiedSpanHistory = Effect.fn("VerifiedSpan.beginHistory")(function* (
  input: BeginVerifiedSpanHistoryInput
): Effect.fn.Return<VerifiedSpanHistory, never, Digest.Digest> {
  const attempt = yield* runAttempt({
    input,
    expectedSource: input.expectedSource,
    matterRef: input.matterRef,
    kind: VerifiedSpanAttemptKind.Enum.Verification,
    previousAttemptId: O.none()
  })
  return VerifiedSpanHistory.make({ attempts: [attempt] })
})

/**
 * Appends a verification of the current source to a history whose last attempt verified.
 *
 * **Details**
 *
 * The new attempt expects the source of the last attempt; a drifted source is kept as a `StaleSource` failure, which a
 * re-anchor may then follow. A history whose last attempt did not verify, or a repeated attempt id, fails as
 * `InvalidHistory`.
 *
 * @category programs
 */
export const verifyCurrentSpanHistory: {
  /**
   * Data-last: the continuation first, giving a function over the history.
   *
   * **Example** (Verify in a pipe)
   *
   * ```ts
   * import type { ContinueVerifiedSpanHistoryInput } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
   * import { verifyCurrentSpanHistory } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
   *
   * const step = (continuation: ContinueVerifiedSpanHistoryInput) => verifyCurrentSpanHistory(continuation)
   * typeof step // => "function"
   * ```
   */
  (
    continuation: ContinueVerifiedSpanHistoryInput
  ): (history: VerifiedSpanHistory) => Effect.Effect<VerifiedSpanHistory, VerifiedSpanError, Digest.Digest>
  /**
   * Data-first: the history and the continuation in one call.
   *
   * **Example** (Verify a history)
   *
   * ```ts
   * import type {
   *   ContinueVerifiedSpanHistoryInput,
   *   VerifiedSpanHistory
   * } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
   * import { verifyCurrentSpanHistory } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
   *
   * const step = (steps: { history: VerifiedSpanHistory; continuation: ContinueVerifiedSpanHistoryInput }) =>
   *   verifyCurrentSpanHistory(steps.history, steps.continuation)
   * typeof step // => "function"
   * ```
   */
  (
    history: VerifiedSpanHistory,
    continuation: ContinueVerifiedSpanHistoryInput
  ): Effect.Effect<VerifiedSpanHistory, VerifiedSpanError, Digest.Digest>
} = dual(
  2,
  Effect.fn("VerifiedSpan.verifyCurrentHistory")(function* (
    history: VerifiedSpanHistory,
    continuation: ContinueVerifiedSpanHistoryInput
  ): Effect.fn.Return<VerifiedSpanHistory, VerifiedSpanError, Digest.Digest> {
    const previous = A.lastNonEmpty(history.attempts)
    if (
      !VerifiedSpanAttemptOutcome.guards.Verified(previous.outcome) ||
      containsAttemptId({ history, attemptId: continuation.attemptId })
    ) {
      return yield* VerifiedSpanError.fromReason("InvalidHistory")
    }
    const attempt = yield* runAttempt({
      input: continuation,
      expectedSource: previous.source,
      matterRef: previous.matterRef,
      kind: VerifiedSpanAttemptKind.Enum.Verification,
      previousAttemptId: O.some(previous.attemptId)
    })
    return appendHistoryAttempt({ history, attempt })
  })
)

/**
 * Appends an explicit re-anchor to the newly proven source after a stale-source drift.
 *
 * **Details**
 *
 * Only a history whose last attempt failed as `StaleSource` after an earlier attempt may be re-anchored, and only to
 * the source that drift observed. Anything else, or a repeated attempt id, fails as `InvalidHistory`.
 *
 * @category programs
 */
export const reanchorVerifiedSpanHistory: {
  /**
   * Data-last: the continuation first, giving a function over the history.
   *
   * **Example** (Re-anchor in a pipe)
   *
   * ```ts
   * import type { ContinueVerifiedSpanHistoryInput } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
   * import { reanchorVerifiedSpanHistory } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
   *
   * const step = (continuation: ContinueVerifiedSpanHistoryInput) => reanchorVerifiedSpanHistory(continuation)
   * typeof step // => "function"
   * ```
   */
  (
    continuation: ContinueVerifiedSpanHistoryInput
  ): (history: VerifiedSpanHistory) => Effect.Effect<VerifiedSpanHistory, VerifiedSpanError, Digest.Digest>
  /**
   * Data-first: the history and the continuation in one call.
   *
   * **Example** (Re-anchor a history)
   *
   * ```ts
   * import type {
   *   ContinueVerifiedSpanHistoryInput,
   *   VerifiedSpanHistory
   * } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
   * import { reanchorVerifiedSpanHistory } from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
   *
   * const step = (steps: { history: VerifiedSpanHistory; continuation: ContinueVerifiedSpanHistoryInput }) =>
   *   reanchorVerifiedSpanHistory(steps.history, steps.continuation)
   * typeof step // => "function"
   * ```
   */
  (
    history: VerifiedSpanHistory,
    continuation: ContinueVerifiedSpanHistoryInput
  ): Effect.Effect<VerifiedSpanHistory, VerifiedSpanError, Digest.Digest>
} = dual(
  2,
  Effect.fn("VerifiedSpan.reanchorHistory")(function* (
    history: VerifiedSpanHistory,
    continuation: ContinueVerifiedSpanHistoryInput
  ): Effect.fn.Return<VerifiedSpanHistory, VerifiedSpanError, Digest.Digest> {
    const previous = A.lastNonEmpty(history.attempts)
    const followsDrift = isStaleSourceFailure(previous.outcome) && O.isSome(previous.previousAttemptId)
    if (
      !followsDrift ||
      !sourceTextIdentityEquivalence(continuation.source, previous.source) ||
      containsAttemptId({ history, attemptId: continuation.attemptId })
    ) {
      return yield* VerifiedSpanError.fromReason("InvalidHistory")
    }
    const attempt = yield* runAttempt({
      input: continuation,
      expectedSource: continuation.source,
      matterRef: previous.matterRef,
      kind: VerifiedSpanAttemptKind.Enum.ReAnchor,
      previousAttemptId: O.some(previous.attemptId)
    })
    return appendHistoryAttempt({ history, attempt })
  })
)
