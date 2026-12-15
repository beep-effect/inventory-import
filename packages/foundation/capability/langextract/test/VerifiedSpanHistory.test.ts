import { expect, it } from "@effect/vitest"
import { assertEquals, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { GroundedExtraction } from "@beep/langextract/Extraction/ExtractionModel"
import {
  beginVerifiedSpanHistory,
  reanchorVerifiedSpanHistory,
  verifyCurrentSpanHistory
} from "@beep/langextract/VerifiedSpan/VerifiedSpanBehavior"
import {
  BeginVerifiedSpanHistoryInput,
  ContinueVerifiedSpanHistoryInput,
  VerifiedSpanAttemptFailure,
  VerifiedSpanAttemptId,
  VerifiedSpanAttemptOutcome,
  VerifiedSpanAttemptRecord,
  VerifiedSpanEngine,
  VerifiedSpanHistory
} from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
import { PosixPath } from "@beep/schema/PosixPath"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { Sha256HexFromBytes } from "@beep/schema/Sha256"
import { SourceTextDigest, SourceTextExtractor, SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { fcRuns } from "./support/fcRuns.ts"

const decodeVerifiedSpanAttemptFailureResult = S.decodeResult(VerifiedSpanAttemptFailure)
const decodeUnknownVerifiedSpanHistoryResult = S.decodeUnknownResult(VerifiedSpanHistory)
const encodeVerifiedSpanHistory = S.encodeEffect(VerifiedSpanHistory)
const encodeUnknownVerifiedSpanAttemptFailureResult = S.encodeUnknownResult(VerifiedSpanAttemptFailure)

const utf8Encoder = new TextEncoder()
const decodeSha256HexFromBytes = S.decodeUnknownEffect(Sha256HexFromBytes)
const historyEquivalence = S.toEquivalence(VerifiedSpanHistory)
const HistoryJson = S.fromJsonString(VerifiedSpanHistory).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)
const engine = VerifiedSpanEngine.make({ name: "fixture-extractor", version: "1" })

const TestCrypto = Digest.layerWebCrypto

const digestText = Effect.fnUntraced(function* (
  sourceText: string
): Effect.fn.Return<SourceTextDigest, S.SchemaError, Digest.Digest> {
  const digest = yield* decodeSha256HexFromBytes(Uint8Array.from(utf8Encoder.encode(sourceText)))
  return SourceTextDigest.make(`sha256:${digest}`)
})

interface SourceIdentityOptions {
  readonly sourceText: string
  readonly scopeRef: string
  readonly normalizationVersion: string
}

const sourceIdentityIn = Effect.fnUntraced(function* ({
  normalizationVersion,
  scopeRef,
  sourceText
}: SourceIdentityOptions): Effect.fn.Return<SourceTextIdentity, S.SchemaError, Digest.Digest> {
  const digest = yield* digestText(sourceText)
  return SourceTextIdentity.make({
    extractor: SourceTextExtractor.make({ name: "fixture-text", version: "1" }),
    locator: PosixPath.make("sources/fixture.txt"),
    normalizationVersion,
    scopeRef,
    sourceDigest: digest,
    sourceRef: "source:verified-span-fixture",
    textDigest: digest
  })
})

const matterRef = "matter:verified-span"

const sourceIdentity = (sourceText: string): Effect.Effect<SourceTextIdentity, S.SchemaError, Digest.Digest> =>
  sourceIdentityIn({ sourceText, scopeRef: matterRef, normalizationVersion: "1" })

const candidate = (text: string): GroundedExtraction =>
  GroundedExtraction.cases.Unaligned.make({
    label: "quotation",
    text
  })

const attemptId = (ordinal: number): VerifiedSpanAttemptId => VerifiedSpanAttemptId.make(`attempt-${ordinal}`)
const attemptedAt = (ordinal: number): string => `2026-08-27T00:00:0${ordinal}.000Z`

const beginInput = ({
  candidates,
  expectedSource,
  ordinal,
  source,
  sourceText
}: {
  readonly ordinal: number
  readonly candidates: ReadonlyArray<GroundedExtraction>
  readonly expectedSource: SourceTextIdentity
  readonly source: SourceTextIdentity
  readonly sourceText: string
}): BeginVerifiedSpanHistoryInput =>
  BeginVerifiedSpanHistoryInput.make({
    attemptId: attemptId(ordinal),
    attemptedAt: attemptedAt(ordinal),
    candidates,
    engine,
    expectedSource,
    matterRef,
    source,
    sourceText
  })

const continuationInput = ({
  candidates,
  ordinal,
  source,
  sourceText
}: {
  readonly ordinal: number
  readonly candidates: ReadonlyArray<GroundedExtraction>
  readonly source: SourceTextIdentity
  readonly sourceText: string
}): ContinueVerifiedSpanHistoryInput =>
  ContinueVerifiedSpanHistoryInput.make({
    attemptId: attemptId(ordinal),
    attemptedAt: attemptedAt(ordinal),
    candidates,
    engine,
    source,
    sourceText
  })

const historyAttemptAt = Effect.fnUntraced(function* ({
  history,
  index
}: {
  readonly history: VerifiedSpanHistory
  readonly index: number
}): Effect.fn.Return<VerifiedSpanAttemptRecord, string> {
  return yield* Effect.fromOption(A.get(history.attempts, index), () => `Missing history attempt ${index}.`)
})

const persistAndReload = Effect.fnUntraced(function* (
  history: VerifiedSpanHistory
): Effect.fn.Return<VerifiedSpanHistory, S.SchemaError> {
  const persisted = yield* HistoryJson.encodeEffect(history)
  return yield* HistoryJson.decodeEffect(persisted)
})

it.layer(TestCrypto)("verified-span persistence and re-anchor history", (it) => {
  it.prop(
    "round-trips schema-derived persisted failures",
    { failure: Arbitrary.schema(VerifiedSpanAttemptFailure) },
    ({ failure }) => {
      const encoded = Result.getOrThrow(encodeUnknownVerifiedSpanAttemptFailureResult(failure))
      const decoded = Result.getOrThrow(decodeVerifiedSpanAttemptFailureResult(encoded))

      expect(S.toEquivalence(VerifiedSpanAttemptFailure)(decoded, failure)).toBe(true)
    },
    { arbitrary: fcRuns(25) }
  )

  it.effect(
    "persists exact raw anchors, raw candidates, source identity, and pinned versions across restart",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const sourceText = "The court wrote “ofﬁce  record.”"
      const source = yield* sourceIdentity(sourceText)
      const history = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 1,
          candidates: [candidate('"office record."')],
          expectedSource: source,
          source,
          sourceText
        })
      )
      const attempt = history.attempts[0]
      const restarted = yield* persistAndReload(history)

      expect(attempt.matterRef).toBe("matter:verified-span")
      expect(attempt.source).toEqual(source)
      expect(attempt.expectedSource).toEqual(source)
      expect(attempt.candidates).toEqual([candidate('"office record."')])
      expect(attempt.engine).toEqual(engine)
      expect(attempt.normalizationVersion).toBe("1")
      expect(attempt.outcome.status).toBe("Verified")
      expect(historyEquivalence(restarted, history)).toBe(true)
      if (VerifiedSpanAttemptOutcome.guards.Verified(attempt.outcome)) {
        const receipt = attempt.outcome.anchors[0].receipt
        expect(receipt.anchor.quote).toBe("“ofﬁce  record.”")
        expect(Str.slice(receipt.anchor.startChar, receipt.anchor.endChar)(sourceText)).toBe(receipt.anchor.quote)
        expect(receipt.source).toEqual(source)
      }
    })
  )

  it.effect(
    "retains source drift before explicitly re-anchoring to a newly proven raw slice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const locator = '"Affirmed."'
      const originalText = "The court wrote “Affirmed.”"
      const revisedText = "Preface. The court wrote “Affirmed.”"
      const originalSource = yield* sourceIdentity(originalText)
      const revisedSource = yield* sourceIdentity(revisedText)
      const initial = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 1,
          candidates: [candidate(locator)],
          expectedSource: originalSource,
          source: originalSource,
          sourceText: originalText
        })
      )
      const prematureReanchor = yield* reanchorVerifiedSpanHistory(
        initial,
        continuationInput({
          ordinal: 2,
          candidates: [candidate(locator)],
          source: revisedSource,
          sourceText: revisedText
        })
      ).pipe(Effect.flip)
      const duplicateAttempt = yield* verifyCurrentSpanHistory(
        initial,
        continuationInput({
          ordinal: 1,
          candidates: [candidate(locator)],
          source: originalSource,
          sourceText: originalText
        })
      ).pipe(Effect.flip)
      const drifted = yield* verifyCurrentSpanHistory(
        initial,
        continuationInput({
          ordinal: 2,
          candidates: [candidate(locator)],
          source: revisedSource,
          sourceText: revisedText
        })
      )
      const unrelatedText = "Unrelated source."
      const unrelatedSource = yield* sourceIdentity(unrelatedText)
      const unrelatedReanchor = yield* reanchorVerifiedSpanHistory(
        drifted,
        continuationInput({
          ordinal: 4,
          candidates: [candidate("source")],
          source: unrelatedSource,
          sourceText: unrelatedText
        })
      ).pipe(Effect.flip)
      const reanchored = yield* reanchorVerifiedSpanHistory(
        drifted,
        continuationInput({
          ordinal: 3,
          candidates: [candidate(locator)],
          source: revisedSource,
          sourceText: revisedText
        })
      )
      const first = reanchored.attempts[0]
      const second = yield* historyAttemptAt({ history: reanchored, index: 1 })
      const third = yield* historyAttemptAt({ history: reanchored, index: 2 })
      const restarted = yield* persistAndReload(reanchored)

      expect(prematureReanchor.reason).toBe("InvalidHistory")
      expect(duplicateAttempt.reason).toBe("InvalidHistory")
      expect(unrelatedReanchor.reason).toBe("InvalidHistory")
      expect(reanchored.attempts[0]).toEqual(initial.attempts[0])
      expect(second.kind).toBe("Verification")
      assertSome(second.previousAttemptId, first.attemptId)
      expect(second.outcome.status).toBe("Failed")
      expect(third.kind).toBe("ReAnchor")
      assertSome(third.previousAttemptId, second.attemptId)
      expect(third.outcome.status).toBe("Verified")
      expect(historyEquivalence(restarted, reanchored)).toBe(true)
      if (VerifiedSpanAttemptOutcome.guards.Failed(second.outcome)) {
        expect(second.outcome.failure).toMatchObject({ reason: "StaleSource", stage: "Source" })
        expect("anchors" in second.outcome).toBe(false)
      }
      if (
        VerifiedSpanAttemptOutcome.guards.Verified(first.outcome) &&
        VerifiedSpanAttemptOutcome.guards.Verified(third.outcome)
      ) {
        const originalAnchor = first.outcome.anchors[0].receipt.anchor
        const revisedAnchor = third.outcome.anchors[0].receipt.anchor

        expect(originalAnchor.startChar).not.toBe(revisedAnchor.startChar)
        expect(Str.slice(originalAnchor.startChar, originalAnchor.endChar)(originalText)).toBe(originalAnchor.quote)
        expect(Str.slice(revisedAnchor.startChar, revisedAnchor.endChar)(revisedText)).toBe(revisedAnchor.quote)
      }
    })
  )

  it.effect(
    "persists a verified-source negative extraction attempt without an anchor or citation entity",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const sourceText = "The engine emitted no candidates."
      const source = yield* sourceIdentity(sourceText)
      const history = yield* beginVerifiedSpanHistory(
        beginInput({ ordinal: 1, candidates: [], expectedSource: source, source, sourceText })
      )
      const encoded = yield* encodeVerifiedSpanHistory(history)
      const restarted = yield* persistAndReload(history)
      const driftedSource = yield* sourceIdentity("Different source text.")
      const staleNegative = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 2,
          candidates: [],
          expectedSource: source,
          source: driftedSource,
          sourceText: "Different source text."
        })
      )
      const reanchorFailure = yield* reanchorVerifiedSpanHistory(
        history,
        continuationInput({ ordinal: 3, candidates: [candidate("engine")], source, sourceText })
      ).pipe(Effect.flip)

      expect(history.attempts[0].outcome.status).toBe("NoCandidates")
      expect(encoded.attempts[0].candidates).toEqual([])
      expect("anchors" in encoded.attempts[0].outcome).toBe(false)
      expect("citationEntity" in encoded.attempts[0]).toBe(false)
      expect(historyEquivalence(restarted, history)).toBe(true)
      expect(reanchorFailure.reason).toBe("InvalidHistory")
      expect(staleNegative.attempts[0].outcome.status).toBe("Failed")
      if (VerifiedSpanAttemptOutcome.guards.Failed(staleNegative.attempts[0].outcome)) {
        expect(staleNegative.attempts[0].outcome.failure.reason).toBe("StaleSource")
      }
    })
  )

  it.effect(
    "persists absent source text as a typed location failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const source = yield* sourceIdentity("")
      const history = yield* beginVerifiedSpanHistory(
        beginInput({ ordinal: 1, candidates: [candidate("fact")], expectedSource: source, source, sourceText: "" })
      )
      const restarted = yield* persistAndReload(history)
      const outcome = restarted.attempts[0].outcome

      expect(outcome.status).toBe("Failed")
      if (VerifiedSpanAttemptOutcome.guards.Failed(outcome)) {
        expect(outcome.failure).toMatchObject({ reason: "AbsentText", stage: "Location" })
        assertNone(outcome.failure.candidateIndex)
      }
      expect("anchors" in outcome).toBe(false)
    })
  )

  it.effect(
    "hashes one verified source only once for a successful candidate batch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const sourceText = "alpha beta"
      const source = yield* sourceIdentity(sourceText)
      const digestCalls = yield* Ref.make(0)
      const digest = yield* Digest.Digest
      const countingDigest = Digest.Digest.of({
        ...digest,
        digest: Effect.fn("VerifiedSpanHistoryTest.countingDigest")((algorithm, data) =>
          digestCalls.pipe(Ref.update(Num.increment), Effect.andThen(digest.digest(algorithm, data)))
        )
      })
      const history = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 1,
          candidates: [candidate("alpha"), candidate("beta")],
          expectedSource: source,
          source,
          sourceText
        })
      ).pipe(Effect.provideService(Digest.Digest, countingDigest))

      expect(history.attempts[0].outcome.status).toBe("Verified")
      const got = yield* Ref.get(digestCalls)
      expect(got).toBe(1)
      const encoded = yield* encodeVerifiedSpanHistory(history)
      const encodedOutcome = encoded.attempts[0].outcome
      if (encodedOutcome.status === "Verified") {
        const swappedAssociations: unknown = {
          attempts: [
            {
              ...encoded.attempts[0],
              outcome: { ...encodedOutcome, anchors: [encodedOutcome.anchors[1], encodedOutcome.anchors[0]] }
            }
          ]
        }
        const swappedReceipts: unknown = {
          attempts: [
            {
              ...encoded.attempts[0],
              outcome: {
                ...encodedOutcome,
                anchors: [
                  { ...encodedOutcome.anchors[0], receipt: encodedOutcome.anchors[1]?.receipt },
                  { ...encodedOutcome.anchors[1], receipt: encodedOutcome.anchors[0]?.receipt }
                ]
              }
            }
          ]
        }
        const duplicatedReceipt: unknown = {
          attempts: [
            {
              ...encoded.attempts[0],
              outcome: {
                ...encodedOutcome,
                anchors: [
                  encodedOutcome.anchors[0],
                  { ...encodedOutcome.anchors[1], receipt: encodedOutcome.anchors[0].receipt }
                ]
              }
            }
          ]
        }
        pipe(decodeUnknownVerifiedSpanHistoryResult(swappedAssociations), Result.isFailure, assertTrue)
        pipe(decodeUnknownVerifiedSpanHistoryResult(swappedReceipts), Result.isFailure, assertTrue)
        pipe(decodeUnknownVerifiedSpanHistoryResult(duplicatedReceipt), Result.isFailure, assertTrue)
      }
    })
  )

  it.effect(
    "persists typed cross-matter, ambiguity, and normalization-version failures with no anchor",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const duplicateText = "same text; same text"
      const duplicateSource = yield* sourceIdentity(duplicateText)
      const crossMatterSource = yield* sourceIdentityIn({
        sourceText: duplicateText,
        scopeRef: "matter:other",
        normalizationVersion: "1"
      })
      const unsupportedSource = yield* sourceIdentityIn({
        sourceText: duplicateText,
        scopeRef: "matter:verified-span",
        normalizationVersion: "2"
      })
      const mixedVersionSource = yield* sourceIdentityIn({
        sourceText: duplicateText,
        scopeRef: "matter:verified-span",
        normalizationVersion: "2"
      })
      const crossMatter = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 1,
          candidates: [candidate("same text")],
          expectedSource: duplicateSource,
          source: crossMatterSource,
          sourceText: duplicateText
        })
      )
      const ambiguous = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 2,
          candidates: [candidate("same text")],
          expectedSource: duplicateSource,
          source: duplicateSource,
          sourceText: duplicateText
        })
      )
      const unsupported = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 3,
          candidates: [candidate("same text")],
          expectedSource: unsupportedSource,
          source: unsupportedSource,
          sourceText: duplicateText
        })
      )
      const mixedVersion = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 4,
          candidates: [candidate("same text")],
          expectedSource: duplicateSource,
          source: mixedVersionSource,
          sourceText: duplicateText
        })
      )
      const restartedCrossMatter = yield* persistAndReload(crossMatter)
      const restartedUnsupported = yield* persistAndReload(unsupported)
      const restartedMixedVersion = yield* persistAndReload(mixedVersion)
      const encodedUnsupported = yield* encodeVerifiedSpanHistory(unsupported)
      const wrongNormalizationMatter: unknown = {
        attempts: [{ ...encodedUnsupported.attempts[0], matterRef: "matter:other" }]
      }
      const wrongNormalizationSourceScope: unknown = {
        attempts: [
          {
            ...encodedUnsupported.attempts[0],
            source: { ...encodedUnsupported.attempts[0].source, scopeRef: "matter:other" }
          }
        ]
      }

      expect(crossMatter.attempts[0].outcome.status).toBe("Failed")
      expect(ambiguous.attempts[0].outcome.status).toBe("Failed")
      expect(unsupported.attempts[0].outcome.status).toBe("Failed")
      expect(mixedVersion.attempts[0].outcome.status).toBe("Failed")
      if (VerifiedSpanAttemptOutcome.guards.Failed(crossMatter.attempts[0].outcome)) {
        expect(crossMatter.attempts[0].outcome.failure).toMatchObject({ reason: "CrossScope", stage: "Source" })
      }
      if (VerifiedSpanAttemptOutcome.guards.Failed(ambiguous.attempts[0].outcome)) {
        expect(ambiguous.attempts[0].outcome.failure).toMatchObject({ reason: "Ambiguous", stage: "Location" })
        assertSome(ambiguous.attempts[0].outcome.failure.candidateIndex, S.Natural.make(0))
      }
      if (VerifiedSpanAttemptOutcome.guards.Failed(unsupported.attempts[0].outcome)) {
        expect(unsupported.attempts[0].outcome.failure).toMatchObject({
          reason: "NormalizationVersionMismatch",
          stage: "Source"
        })
      }
      expect("anchors" in crossMatter.attempts[0].outcome).toBe(false)
      expect("anchors" in ambiguous.attempts[0].outcome).toBe(false)
      expect("anchors" in unsupported.attempts[0].outcome).toBe(false)
      expect(historyEquivalence(restartedCrossMatter, crossMatter)).toBe(true)
      expect(historyEquivalence(restartedUnsupported, unsupported)).toBe(true)
      expect(historyEquivalence(restartedMixedVersion, mixedVersion)).toBe(true)
      pipe(decodeUnknownVerifiedSpanHistoryResult(wrongNormalizationMatter), Result.isFailure, assertTrue)
      pipe(decodeUnknownVerifiedSpanHistoryResult(wrongNormalizationSourceScope), Result.isFailure, assertTrue)
    })
  )

  it.effect(
    "rejects re-anchor after an initial drift failure with no prior verified authority",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const originalText = "Original source."
      const revisedText = "Revised source."
      const originalSource = yield* sourceIdentity(originalText)
      const revisedSource = yield* sourceIdentity(revisedText)
      const initialFailure = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 1,
          candidates: [candidate("source")],
          expectedSource: originalSource,
          source: revisedSource,
          sourceText: revisedText
        })
      )
      const failure = yield* reanchorVerifiedSpanHistory(
        initialFailure,
        continuationInput({
          ordinal: 2,
          candidates: [candidate("source")],
          source: revisedSource,
          sourceText: revisedText
        })
      ).pipe(Effect.flip)

      expect(initialFailure.attempts[0].outcome.status).toBe("Failed")
      expect(failure.reason).toBe("InvalidHistory")
    })
  )

  it.effect(
    "rejects tampered predecessor links and contradictory no-candidate outcomes on decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const locator = '"Affirmed."'
      const originalText = "The court wrote “Affirmed.”"
      const revisedText = "Preface. The court wrote “Affirmed.”"
      const originalSource = yield* sourceIdentity(originalText)
      const revisedSource = yield* sourceIdentity(revisedText)
      const initial = yield* beginVerifiedSpanHistory(
        beginInput({
          ordinal: 1,
          candidates: [candidate(locator)],
          expectedSource: originalSource,
          source: originalSource,
          sourceText: originalText
        })
      )
      const drifted = yield* verifyCurrentSpanHistory(
        initial,
        continuationInput({
          ordinal: 2,
          candidates: [candidate(locator)],
          source: revisedSource,
          sourceText: revisedText
        })
      )
      const reanchored = yield* reanchorVerifiedSpanHistory(
        drifted,
        continuationInput({
          ordinal: 3,
          candidates: [candidate(locator)],
          source: revisedSource,
          sourceText: revisedText
        })
      )
      const encoded = yield* encodeVerifiedSpanHistory(reanchored)
      const first = encoded.attempts[0]
      const second = yield* Effect.fromOption(A.get(encoded.attempts, 1), () => "Missing encoded drift attempt.")
      const third = yield* Effect.fromOption(A.get(encoded.attempts, 2), () => "Missing encoded re-anchor attempt.")
      const tamperedLink: unknown = {
        attempts: [
          first,
          second,
          {
            ...third,
            previousAttemptId: first.attemptId
          }
        ]
      }
      const contradictoryNegative: unknown = {
        attempts: [
          {
            ...first,
            outcome: { status: "NoCandidates" }
          }
        ]
      }
      const reanchorWithoutDrift: unknown = {
        attempts: [
          first,
          {
            ...second,
            outcome: {
              status: "Failed",
              failure: {
                reason: "QuoteMismatch",
                stage: "Anchor"
              }
            }
          },
          third
        ]
      }
      const reanchorWithMismatchedExpectation: unknown = {
        attempts: [
          first,
          second,
          {
            ...third,
            expectedSource: first.source
          }
        ]
      }
      const verifiedWithWrongMatter: unknown = {
        attempts: [{ ...first, matterRef: "matter:other" }]
      }
      const verifiedWithWrongExpectedSource: unknown = {
        attempts: [{ ...first, expectedSource: third.source }]
      }
      const verifiedWithWrongResolvedSource: unknown = {
        attempts: [{ ...first, source: third.source }]
      }
      const wrongNormalizationVersion: unknown = {
        attempts: [{ ...first, normalizationVersion: "2" }]
      }
      const authorityChangingVerification: unknown = {
        attempts: [
          first,
          {
            ...third,
            attemptId: second.attemptId,
            kind: "Verification",
            previousAttemptId: first.attemptId
          }
        ]
      }
      const outOfRangeCandidate: unknown = {
        attempts: [
          {
            ...first,
            outcome: {
              status: "Failed",
              failure: { candidateIndex: 99, reason: "QuoteMismatch", stage: "Anchor" }
            }
          }
        ]
      }
      const indexedSourceFailure: unknown = {
        attempts: [
          {
            ...first,
            outcome: {
              status: "Failed",
              failure: { candidateIndex: 0, reason: "StaleSource", stage: "Source" }
            }
          }
        ]
      }
      const unindexedAnchorFailure: unknown = {
        attempts: [
          {
            ...first,
            outcome: { status: "Failed", failure: { reason: "QuoteMismatch", stage: "Anchor" } }
          }
        ]
      }
      const emptyLocationFailure: unknown = {
        attempts: [
          {
            ...first,
            candidates: [],
            outcome: { status: "Failed", failure: { reason: "NotFound", stage: "Location" } }
          }
        ]
      }
      const unindexedCandidateLocationFailure: unknown = {
        attempts: [
          {
            ...first,
            outcome: { status: "Failed", failure: { reason: "NotFound", stage: "Location" } }
          }
        ]
      }
      const indexedGlobalLocationFailure: unknown = {
        attempts: [
          {
            ...first,
            outcome: {
              status: "Failed",
              failure: { candidateIndex: 0, reason: "AbsentText", stage: "Location" }
            }
          }
        ]
      }
      const duplicateAttemptId: unknown = {
        attempts: [first, { ...second, attemptId: first.attemptId }]
      }
      const initialStaleThenReanchor: unknown = {
        attempts: [
          { ...second, previousAttemptId: undefined },
          { ...third, previousAttemptId: second.attemptId }
        ]
      }
      const changedReceiptSource: unknown = {
        attempts: [
          {
            ...first,
            outcome:
              first.outcome.status === "Verified"
                ? {
                    ...first.outcome,
                    anchors: [
                      {
                        ...first.outcome.anchors[0],
                        receipt: { ...first.outcome.anchors[0].receipt, source: third.source }
                      }
                    ]
                  }
                : first.outcome
          }
        ]
      }
      const wrongAnchorCount: unknown = {
        attempts: [
          {
            ...first,
            outcome:
              first.outcome.status === "Verified"
                ? { ...first.outcome, anchors: [first.outcome.anchors[0], first.outcome.anchors[0]] }
                : first.outcome
          }
        ]
      }
      const supportedNormalizationFailure: unknown = {
        attempts: [
          {
            ...first,
            outcome: {
              status: "Failed",
              failure: { reason: "NormalizationVersionMismatch", stage: "Source" }
            }
          }
        ]
      }

      const tamperedHistories = {
        tamperedLink,
        contradictoryNegative,
        reanchorWithoutDrift,
        reanchorWithMismatchedExpectation,
        verifiedWithWrongMatter,
        verifiedWithWrongExpectedSource,
        verifiedWithWrongResolvedSource,
        wrongNormalizationVersion,
        authorityChangingVerification,
        outOfRangeCandidate,
        indexedSourceFailure,
        unindexedAnchorFailure,
        emptyLocationFailure,
        unindexedCandidateLocationFailure,
        indexedGlobalLocationFailure,
        duplicateAttemptId,
        initialStaleThenReanchor,
        changedReceiptSource,
        wrongAnchorCount,
        supportedNormalizationFailure
      }

      for (const [invariant, history] of R.toEntries(tamperedHistories)) {
        assertEquals(Result.isFailure(decodeUnknownVerifiedSpanHistoryResult(history)), true, invariant)
      }
    })
  )
})
