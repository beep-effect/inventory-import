/**
 * Durable verified-span attempts and the linked history they form.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { TextAnchorVerificationReceipt, VerifiedTextAnchorErrorReason } from "@beep/text/VerifiedTextAnchor"

import { MAX_EXTRACTION_CANDIDATES } from "../Extraction/ExtractionConfig.data.ts"
import { GroundedExtraction } from "../Extraction/ExtractionModel.schema.ts"
import { $I } from "../internal/identity.ts"
import { VerifiedSpanErrorReason } from "./VerifiedSpan.errors.ts"
import { VERIFIED_SPAN_NORMALIZATION_VERSION } from "./VerifiedSpanConfig.data.ts"
import { normalizeTextLocator } from "./VerifiedSpanNormalization.ts"

/**
 * An exact raw source chunk with an explicit global UTF-16 start offset.
 *
 * **Example** (Make a raw chunk)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { RawTextChunk } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * RawTextChunk.make({ startChar: S.Natural.make(0), text: "alpha " }).text // => "alpha "
 * ```
 *
 * @see {@link RawTextChunk.Encoded} for the `startChar` and `text` fields
 * @category models
 */
export class RawTextChunk extends S.Opaque<RawTextChunk, { readonly brand: unique symbol }>()(
  S.Struct({
    startChar: S.Natural.annotateKey({
      description: "Global UTF-16 code-unit offset of the first code unit in text."
    }),
    text: S.NonEmptyString.annotateKey({
      description: "Exact raw chunk text, including every separator after the preceding content."
    })
  }).pipe(
    $I.annotate("RawTextChunk", {
      description: "An exact raw source chunk with an explicit global UTF-16 start offset."
    })
  )
) {}

export declare namespace RawTextChunk {
  /**
   * Encoded representation of {@link RawTextChunk}.
   *
   * @see {@link RawTextChunk} for the schema that checks the `startChar` and `text` fields
   * @category models
   */
  export interface Encoded {
    readonly startChar: number
    readonly text: string
  }
}

/**
 * Stable identifier linking one persisted verified-span attempt to its predecessor.
 *
 * **Example** (Make an attempt id)
 *
 * ```ts
 * import { VerifiedSpanAttemptId } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanAttemptId.make("attempt-1") // => "attempt-1"
 * ```
 *
 * @see {@link VerifiedSpanAttemptId.Encoded} for the verified span attempt id supplied as a string
 * @category models
 */
export const VerifiedSpanAttemptId = S.NonEmptyString.pipe(
  S.brand("VerifiedSpanAttemptId"),
  $I.annotate("VerifiedSpanAttemptId", {
    description: "Stable identifier linking one persisted verified-span attempt to its predecessor."
  })
)

export type VerifiedSpanAttemptId = typeof VerifiedSpanAttemptId.Type

export declare namespace VerifiedSpanAttemptId {
  /**
   * Encoded representation of {@link VerifiedSpanAttemptId}.
   *
   * @see {@link VerifiedSpanAttemptId} for the schema that checks the verified span attempt id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Named and versioned engine responsible for one raw grounded-extraction candidate batch.
 *
 * **Example** (Name an engine)
 *
 * ```ts
 * import { VerifiedSpanEngine } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanEngine.make({ name: "fixture-extractor", version: "1" }).name // => "fixture-extractor"
 * ```
 *
 * @see {@link VerifiedSpanEngine.Encoded} for the `name` and `version` fields
 * @category models
 */
export class VerifiedSpanEngine extends S.Opaque<VerifiedSpanEngine, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.annotateKey({
      description: "Stable extraction or verification engine name."
    }),
    version: S.NonEmptyString.annotateKey({
      description: "Pinned engine version that produced the persisted candidates."
    })
  }).pipe(
    $I.annotate("VerifiedSpanEngine", {
      description: "Named and versioned engine responsible for one raw grounded-extraction candidate batch."
    })
  )
) {}

export declare namespace VerifiedSpanEngine {
  /**
   * Encoded representation of {@link VerifiedSpanEngine}.
   *
   * @see {@link VerifiedSpanEngine} for the schema that checks the `name` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: string
  }
}

/**
 * Closed kind vocabulary for initial or current verification and explicit re-anchor attempts.
 *
 * **Example** (Check an attempt kind)
 *
 * ```ts
 * import { VerifiedSpanAttemptKind } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanAttemptKind.is.ReAnchor("ReAnchor") // => true
 * ```
 *
 * @see {@link VerifiedSpanAttemptKind.Encoded} for the input alternatives `"Verification"` and `"ReAnchor"`
 * @category models
 */
export const VerifiedSpanAttemptKind = LiteralKit(["Verification", "ReAnchor"]).pipe(
  $I.annotate("VerifiedSpanAttemptKind", {
    description: "Closed kind vocabulary for initial or current verification and explicit re-anchor attempts."
  })
)

export type VerifiedSpanAttemptKind = typeof VerifiedSpanAttemptKind.Type

export declare namespace VerifiedSpanAttemptKind {
  /**
   * Encoded representation of {@link VerifiedSpanAttemptKind}.
   *
   * @see {@link VerifiedSpanAttemptKind} for the schema that distinguishes the cases `"Verification"` and `"ReAnchor"`
   * @category models
   */
  export type Encoded = "Verification" | "ReAnchor"
}

/**
 * Closed stage vocabulary for source, locator and exact-anchor verification failures.
 *
 * **Example** (Check a failure stage)
 *
 * ```ts
 * import { VerifiedSpanAttemptFailureStage } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanAttemptFailureStage.is.Location("Location") // => true
 * ```
 *
 * @see {@link VerifiedSpanAttemptFailureStage.Encoded} for the input alternatives including `"Source"` and `"Location"`
 * @category models
 */
export const VerifiedSpanAttemptFailureStage = LiteralKit(["Source", "Location", "Anchor"]).pipe(
  $I.annotate("VerifiedSpanAttemptFailureStage", {
    description: "Closed stage vocabulary for source, locator and exact-anchor verification failures."
  })
)

export type VerifiedSpanAttemptFailureStage = typeof VerifiedSpanAttemptFailureStage.Type

export declare namespace VerifiedSpanAttemptFailureStage {
  /**
   * Encoded representation of {@link VerifiedSpanAttemptFailureStage}.
   *
   * @see {@link VerifiedSpanAttemptFailureStage} for the schema that distinguishes the cases including `"Source"` and `"Location"`
   * @category models
   */
  export type Encoded = "Source" | "Location" | "Anchor"
}

/**
 * Typed fail-closed reason retained by a verified-span attempt regardless of failure stage.
 *
 * **Example** (Check a failure reason)
 *
 * ```ts
 * import { VerifiedSpanAttemptFailureReason } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanAttemptFailureReason.is.StaleSource("StaleSource") // => true
 * ```
 *
 * @see {@link VerifiedSpanAttemptFailureReason.Encoded} for the input alternatives {@link VerifiedSpanErrorReason.Encoded} and {@link VerifiedTextAnchorErrorReason.Encoded}
 * @category models
 */
export const VerifiedSpanAttemptFailureReason = LiteralKit([
  ...VerifiedSpanErrorReason.literals,
  ...VerifiedTextAnchorErrorReason.literals
]).pipe(
  $I.annotate("VerifiedSpanAttemptFailureReason", {
    description: "Typed fail-closed reason retained by a verified-span attempt regardless of failure stage."
  })
)

export type VerifiedSpanAttemptFailureReason = typeof VerifiedSpanAttemptFailureReason.Type

export declare namespace VerifiedSpanAttemptFailureReason {
  /**
   * Encoded representation of {@link VerifiedSpanAttemptFailureReason}.
   *
   * @see {@link VerifiedSpanAttemptFailureReason} for the schema that combines the literals of {@link VerifiedSpanErrorReason.Encoded} and {@link VerifiedTextAnchorErrorReason.Encoded}
   * @category models
   */
  export type Encoded = VerifiedSpanErrorReason.Encoded | VerifiedTextAnchorErrorReason.Encoded
}

const isSourceFailureReason = S.is(
  VerifiedSpanAttemptFailureReason.pick(["CrossScope", "NormalizationVersionMismatch", "StaleSource"])
)
const isLocationFailureReason = S.is(
  VerifiedSpanAttemptFailureReason.pick(["AbsentText", "Ambiguous", "LimitExceeded", "MalformedSource", "NotFound"])
)
const isAnchorFailureReason = S.is(VerifiedSpanAttemptFailureReason.pick(["InvalidAnchor", "QuoteMismatch"]))
const isGlobalLocationFailureReason = S.is(VerifiedSpanAttemptFailureReason.pick(["AbsentText", "LimitExceeded"]))

interface AttemptFailureFields {
  readonly candidateIndex: O.Option<number>
  readonly reason: VerifiedSpanAttemptFailureReason
  readonly stage: VerifiedSpanAttemptFailureStage
}

const hasConsistentFailureStage = (failure: AttemptFailureFields): boolean =>
  VerifiedSpanAttemptFailureStage.match(failure.stage, {
    Anchor: () => isAnchorFailureReason(failure.reason),
    Location: () => isLocationFailureReason(failure.reason),
    Source: () => isSourceFailureReason(failure.reason)
  })

/**
 * Sanitized stage and reason retained when a source, locator or anchor verification fails closed.
 *
 * **Example** (Record a location failure)
 *
 * ```ts
 * import { VerifiedSpanAttemptFailure } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanAttemptFailure.make({ reason: "NotFound", stage: "Location" }).stage // => "Location"
 * ```
 *
 * @see {@link VerifiedSpanAttemptFailure.Encoded} for fields such as `candidateIndex` and `reason`
 * @category models
 */
export class VerifiedSpanAttemptFailure extends S.Opaque<
  VerifiedSpanAttemptFailure,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    candidateIndex: S.Natural.pipe(
      S.annotateKey({ description: "The index of the candidate that failed, when one did." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    reason: VerifiedSpanAttemptFailureReason,
    stage: VerifiedSpanAttemptFailureStage
  })
    .check(
      S.makeFilter(hasConsistentFailureStage, {
        title: "Verified Span Attempt Failure Stage",
        description: "Checks that each persisted failure reason belongs to its source, locator or anchor stage."
      })
    )
    .pipe(
      $I.annotate("VerifiedSpanAttemptFailure", {
        description: "Sanitized stage and reason retained when a source, locator or anchor verification fails closed."
      })
    )
) {}

export declare namespace VerifiedSpanAttemptFailure {
  /**
   * Encoded representation of {@link VerifiedSpanAttemptFailure}.
   *
   * @see {@link VerifiedSpanAttemptFailure} for the schema that checks fields such as `candidateIndex` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly candidateIndex?: number
    readonly reason: VerifiedSpanAttemptFailureReason.Encoded
    readonly stage: VerifiedSpanAttemptFailureStage.Encoded
  }
}

/**
 * Verified anchor receipt paired with its stable position in the retained raw candidate batch.
 *
 * **Example** (Read the candidate position)
 *
 * ```ts
 * import { VerifiedSpanCandidateAnchorReceipt } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanCandidateAnchorReceipt.fields.candidateIndex !== undefined // => true
 * ```
 *
 * @see {@link VerifiedSpanCandidateAnchorReceipt.Encoded} for the `candidateIndex` and `receipt` fields
 * @category models
 */
export class VerifiedSpanCandidateAnchorReceipt extends S.Opaque<
  VerifiedSpanCandidateAnchorReceipt,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    candidateIndex: S.Natural.annotateKey({
      description: "Zero-based position of the raw candidate associated with receipt."
    }),
    receipt: TextAnchorVerificationReceipt
  }).pipe(
    $I.annotate("VerifiedSpanCandidateAnchorReceipt", {
      description: "Verified anchor receipt paired with its stable position in the retained raw candidate batch."
    })
  )
) {}

export declare namespace VerifiedSpanCandidateAnchorReceipt {
  /**
   * Encoded representation of {@link VerifiedSpanCandidateAnchorReceipt}.
   *
   * @see {@link VerifiedSpanCandidateAnchorReceipt} for the schema that checks the `candidateIndex` and `receipt` fields
   * @category models
   */
  export interface Encoded {
    readonly candidateIndex: number
    readonly receipt: TextAnchorVerificationReceipt.Encoded
  }
}

class VerifiedSpanAttemptVerified extends S.Opaque<VerifiedSpanAttemptVerified, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Verified"),
    anchors: S.NonEmptyArray(VerifiedSpanCandidateAnchorReceipt)
  }).pipe(
    $I.annotate("VerifiedSpanAttemptVerified", {
      description: "Successful attempt retaining one exact verified-anchor receipt for every raw candidate."
    })
  )
) {}

class VerifiedSpanAttemptFailed extends S.Opaque<VerifiedSpanAttemptFailed, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Failed"),
    failure: VerifiedSpanAttemptFailure
  }).pipe(
    $I.annotate("VerifiedSpanAttemptFailed", {
      description: "Fail-closed attempt retaining its typed sanitized failure and no verified anchors."
    })
  )
) {}

class VerifiedSpanAttemptNoCandidates extends S.Opaque<
  VerifiedSpanAttemptNoCandidates,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    status: S.tag("NoCandidates")
  }).pipe(
    $I.annotate("VerifiedSpanAttemptNoCandidates", {
      description: "Negative extraction attempt that produced no candidates and therefore no downstream entity."
    })
  )
) {}

/**
 * Closed persisted outcome for verified, fail-closed and no-candidate extraction attempts.
 *
 * **Example** (Record a negative attempt)
 *
 * ```ts
 * import { VerifiedSpanAttemptOutcome } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanAttemptOutcome.cases.NoCandidates.make({}).status // => "NoCandidates"
 * ```
 *
 * @see {@link VerifiedSpanAttemptOutcome.Encoded} for the verified, failed and no-candidate records
 * @category models
 */
export const VerifiedSpanAttemptOutcome = S.Union([
  VerifiedSpanAttemptVerified,
  VerifiedSpanAttemptFailed,
  VerifiedSpanAttemptNoCandidates
]).pipe(
  S.toTaggedUnion("status"),
  $I.annotate("VerifiedSpanAttemptOutcome", {
    description: "Closed persisted outcome for verified, fail-closed and no-candidate extraction attempts."
  })
)

export type VerifiedSpanAttemptOutcome = typeof VerifiedSpanAttemptOutcome.Type

interface VerifiedOutcomeEncoded {
  readonly status: "Verified"
  readonly anchors: readonly [
    VerifiedSpanCandidateAnchorReceipt.Encoded,
    ...ReadonlyArray<VerifiedSpanCandidateAnchorReceipt.Encoded>
  ]
}

interface FailedOutcomeEncoded {
  readonly status: "Failed"
  readonly failure: VerifiedSpanAttemptFailure.Encoded
}

interface NoCandidatesOutcomeEncoded {
  readonly status: "NoCandidates"
}

export declare namespace VerifiedSpanAttemptOutcome {
  /**
   * Encoded representation of {@link VerifiedSpanAttemptOutcome}.
   *
   * @see {@link VerifiedSpanAttemptOutcome} for how the schema distinguishes the three outcomes by status
   * @category models
   */
  export type Encoded = VerifiedOutcomeEncoded | FailedOutcomeEncoded | NoCandidatesOutcomeEncoded
}

const IsoDateTimeString = S.Trim.check(
  S.isNonEmpty(),
  S.makeFilter((value: string) => O.isSome(DateTime.make(value)), {
    title: "ISO DateTime String",
    description: "Accepts any string DateTime.make parses; generation stays inside a constructive ISO 8601 UTC shape.",
    arbitraryConstraint: {
      patterns: [
        {
          source: "^\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|1\\d|2[0-8])T(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d\\.\\d{3}Z$",
          flags: ""
        }
      ]
    }
  })
).pipe(
  $I.annotate("IsoDateTimeString", {
    description:
      "Trimmed, non-empty datetime string that DateTime.make parses, kept verbatim because attempt timestamps are persisted strings."
  })
)

const GroundedExtractionBatch = S.Array(GroundedExtraction).check(
  S.isMaxLength(MAX_EXTRACTION_CANDIDATES, {
    title: "Verified Span Attempt Candidate Limit",
    description: "Checks that a persisted raw candidate batch stays within the extraction capability bound."
  })
)

const sourceTextIdentityEquivalence = S.toEquivalence(SourceTextIdentity)
const attemptIdEquivalence = S.toEquivalence(VerifiedSpanAttemptId)

interface AttemptRecordFields {
  readonly attemptId: VerifiedSpanAttemptId
  readonly candidates: ReadonlyArray<GroundedExtraction>
  readonly expectedSource: SourceTextIdentity
  readonly kind: VerifiedSpanAttemptKind
  readonly matterRef: string
  readonly outcome: VerifiedSpanAttemptOutcome
  readonly previousAttemptId: O.Option<VerifiedSpanAttemptId>
  readonly source: SourceTextIdentity
}

interface AttemptFailure {
  readonly attempt: AttemptRecordFields
  readonly failure: AttemptFailureFields
}

const hasConsistentAttemptLink = (attempt: AttemptRecordFields): boolean =>
  VerifiedSpanAttemptKind.match(attempt.kind, {
    ReAnchor: () =>
      O.isSome(attempt.previousAttemptId) && sourceTextIdentityEquivalence(attempt.expectedSource, attempt.source),
    Verification: () => true
  })

const hasCandidateAt = ({ attempt, failure }: AttemptFailure): boolean =>
  O.exists(failure.candidateIndex, (index) => index < A.length(attempt.candidates))

const hasConsistentFailureCandidates = ({ attempt, failure }: AttemptFailure): boolean =>
  VerifiedSpanAttemptFailureStage.match(failure.stage, {
    Anchor: () => A.isReadonlyArrayNonEmpty(attempt.candidates) && hasCandidateAt({ attempt, failure }),
    Location: () =>
      A.isReadonlyArrayNonEmpty(attempt.candidates) &&
      failure.candidateIndex.pipe(
        O.match({
          onNone: () => isGlobalLocationFailureReason(failure.reason),
          onSome: (index) => index < A.length(attempt.candidates) && !isGlobalLocationFailureReason(failure.reason)
        })
      ),
    Source: () => O.isNone(failure.candidateIndex)
  })

const sourceFailureMatchesEvidence = ({ attempt, failure }: AttemptFailure): boolean => {
  const inMatter =
    Eq.equals(attempt.matterRef, attempt.expectedSource.scopeRef) &&
    Eq.equals(attempt.matterRef, attempt.source.scopeRef)
  const versionSupported =
    Eq.equals(attempt.expectedSource.normalizationVersion, VERIFIED_SPAN_NORMALIZATION_VERSION) &&
    Eq.equals(attempt.source.normalizationVersion, VERIFIED_SPAN_NORMALIZATION_VERSION)
  if (!inMatter) {
    return VerifiedSpanAttemptFailureReason.is.CrossScope(failure.reason)
  }
  if (!versionSupported) {
    return VerifiedSpanAttemptFailureReason.is.NormalizationVersionMismatch(failure.reason)
  }
  return VerifiedSpanAttemptFailureReason.is.StaleSource(failure.reason)
}

const hasConsistentAttemptSource = (attempt: AttemptRecordFields): boolean => {
  const hasAuthorizedSource =
    Eq.equals(attempt.matterRef, attempt.expectedSource.scopeRef) &&
    Eq.equals(attempt.matterRef, attempt.source.scopeRef) &&
    Eq.equals(attempt.expectedSource.normalizationVersion, VERIFIED_SPAN_NORMALIZATION_VERSION) &&
    Eq.equals(attempt.source.normalizationVersion, VERIFIED_SPAN_NORMALIZATION_VERSION) &&
    sourceTextIdentityEquivalence(attempt.expectedSource, attempt.source)
  return VerifiedSpanAttemptOutcome.match(attempt.outcome, {
    Failed: ({ failure }) =>
      VerifiedSpanAttemptFailureStage.match(failure.stage, {
        Anchor: () => hasAuthorizedSource,
        Location: () => hasAuthorizedSource,
        Source: () => sourceFailureMatchesEvidence({ attempt, failure })
      }),
    NoCandidates: () => hasAuthorizedSource,
    Verified: () => hasAuthorizedSource
  })
}

const hasConsistentAttemptOutcome = (attempt: AttemptRecordFields): boolean =>
  VerifiedSpanAttemptOutcome.match(attempt.outcome, {
    Failed: ({ failure }) => hasConsistentFailureCandidates({ attempt, failure }),
    NoCandidates: () => A.isReadonlyArrayEmpty(attempt.candidates),
    Verified: ({ anchors }) =>
      A.isReadonlyArrayNonEmpty(attempt.candidates) &&
      Eq.equals(A.length(anchors), A.length(attempt.candidates)) &&
      A.every(
        anchors,
        ({ candidateIndex, receipt }, index) =>
          Eq.equals(candidateIndex, index) &&
          sourceTextIdentityEquivalence(receipt.source, attempt.source) &&
          O.exists(A.get(attempt.candidates, index), ({ text }) =>
            Eq.equals(normalizeTextLocator(text), normalizeTextLocator(receipt.anchor.quote))
          )
      )
  })

/**
 * Durable matter-scoped candidate attempt retaining source identity, raw candidates, versions, predecessor and a
 * closed outcome.
 *
 * **Details**
 *
 * Decoding refuses an attempt whose re-anchor has no predecessor or changes its expected source, whose source-stage
 * failure disagrees with the identities it keeps, or whose outcome disagrees with its candidates: a negative attempt
 * has none, and a verified one keeps one source-matched anchor per candidate, in order.
 *
 * **Example** (Read the record's fields)
 *
 * ```ts
 * import { VerifiedSpanAttemptRecord } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanAttemptRecord.fields.matterRef !== undefined // => true
 * ```
 *
 * @see {@link VerifiedSpanAttemptRecord.Encoded} for fields such as `attemptId` and `attemptedAt`
 * @see {@link VerifiedSpanAttemptFailure} for the details recorded on failure
 * @see {@link VerifiedSpanAttemptOutcome} for the possible outcomes of an attempt
 * @see {@link VerifiedSpanAttemptKind} for the kinds of attempt
 * @category models
 */
export class VerifiedSpanAttemptRecord extends S.Opaque<VerifiedSpanAttemptRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    attemptId: VerifiedSpanAttemptId,
    attemptedAt: IsoDateTimeString,
    candidates: GroundedExtractionBatch,
    engine: VerifiedSpanEngine,
    expectedSource: SourceTextIdentity,
    kind: VerifiedSpanAttemptKind,
    matterRef: S.NonEmptyString,
    normalizationVersion: S.tag(VERIFIED_SPAN_NORMALIZATION_VERSION),
    outcome: VerifiedSpanAttemptOutcome,
    previousAttemptId: VerifiedSpanAttemptId.pipe(
      S.annotateKey({ description: "The attempt this one follows, absent on the first attempt of a history." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    source: SourceTextIdentity
  })
    .check(
      S.makeFilter(hasConsistentAttemptLink, {
        title: "Verified Span Attempt Link",
        description:
          "Checks that every re-anchor attempt identifies its immediate predecessor and makes its newly proven source explicit."
      }),
      S.makeFilter(hasConsistentAttemptSource, {
        title: "Verified Span Attempt Source",
        description:
          "Checks matter, source and normalization authority while keeping only evidence-matched source-stage failures."
      }),
      S.makeFilter(hasConsistentAttemptOutcome, {
        title: "Verified Span Attempt Outcome",
        description:
          "Checks that negative attempts have no candidates and successful attempts retain one source-matched anchor per candidate."
      })
    )
    .pipe(
      $I.annotate("VerifiedSpanAttemptRecord", {
        description:
          "Durable matter-scoped candidate attempt retaining source identity, raw candidates, versions, predecessor and a closed outcome."
      })
    )
) {}

export declare namespace VerifiedSpanAttemptRecord {
  /**
   * Encoded representation of {@link VerifiedSpanAttemptRecord}.
   *
   * @see {@link VerifiedSpanAttemptRecord} for the schema that checks fields such as `attemptId` and `attemptedAt`
   * @category models
   */
  export interface Encoded {
    readonly attemptId: VerifiedSpanAttemptId.Encoded
    readonly attemptedAt: string
    readonly candidates: ReadonlyArray<GroundedExtraction.Encoded>
    readonly engine: VerifiedSpanEngine.Encoded
    readonly expectedSource: SourceTextIdentity.Encoded
    readonly kind: VerifiedSpanAttemptKind.Encoded
    readonly matterRef: string
    readonly normalizationVersion: typeof VERIFIED_SPAN_NORMALIZATION_VERSION
    readonly outcome: VerifiedSpanAttemptOutcome.Encoded
    readonly previousAttemptId?: VerifiedSpanAttemptId.Encoded
    readonly source: SourceTextIdentity.Encoded
  }
}

interface AttemptTransition {
  readonly previous: VerifiedSpanAttemptRecord
  readonly attempt: VerifiedSpanAttemptRecord
}

const hasAllowedAttemptTransition = ({ attempt, previous }: AttemptTransition): boolean =>
  sourceTextIdentityEquivalence(attempt.expectedSource, previous.source) &&
  VerifiedSpanAttemptKind.match(attempt.kind, {
    ReAnchor: () =>
      VerifiedSpanAttemptOutcome.guards.Failed(previous.outcome) &&
      VerifiedSpanAttemptFailureReason.is.StaleSource(previous.outcome.failure.reason) &&
      O.isSome(previous.previousAttemptId),
    Verification: () => VerifiedSpanAttemptOutcome.guards.Verified(previous.outcome)
  })

const hasLinkedAttemptHistory = (history: {
  readonly attempts: A.NonEmptyReadonlyArray<VerifiedSpanAttemptRecord>
}): boolean => {
  const first = A.headNonEmpty(history.attempts)
  const uniqueIds = Eq.equals(
    A.length(
      A.dedupeWith(
        A.map(history.attempts, ({ attemptId }) => attemptId),
        attemptIdEquivalence
      )
    ),
    A.length(history.attempts)
  )
  const [, linked] = A.reduce(
    A.drop(history.attempts, 1),
    [first, VerifiedSpanAttemptKind.is.Verification(first.kind) && O.isNone(first.previousAttemptId)] as const,
    ([previous, valid], attempt): readonly [VerifiedSpanAttemptRecord, boolean] => [
      attempt,
      valid &&
        Eq.equals(first.matterRef, attempt.matterRef) &&
        hasAllowedAttemptTransition({ previous, attempt }) &&
        O.exists(attempt.previousAttemptId, (previousAttemptId) =>
          attemptIdEquivalence(previousAttemptId, previous.attemptId)
        )
    ]
  )
  return uniqueIds && linked
}

/**
 * Append-only same-matter history linking source verification, fail-closed drift and re-anchor attempts.
 *
 * **Details**
 *
 * Decoding refuses a history with a repeated attempt id, one that does not start with a verification, a step to
 * another matter, a re-anchor that does not follow a stale-source failure, a verification that does not follow a
 * verified attempt, or a predecessor link to anything but the attempt just before.
 *
 * **Example** (Read the history's field)
 *
 * ```ts
 * import { VerifiedSpanHistory } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * VerifiedSpanHistory.fields.attempts !== undefined // => true
 * ```
 *
 * @see {@link VerifiedSpanHistory.Encoded} for the `attempts` field
 * @category models
 */
export class VerifiedSpanHistory extends S.Opaque<VerifiedSpanHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    attempts: S.NonEmptyArray(VerifiedSpanAttemptRecord)
  })
    .check(
      S.makeFilter(hasLinkedAttemptHistory, {
        title: "Verified Span Attempt History",
        description:
          "Checks unique attempt ids, one initial verification, permitted verification and re-anchor transitions, same-matter continuity and immediate predecessor links."
      })
    )
    .pipe(
      $I.annotate("VerifiedSpanHistory", {
        description:
          "Append-only same-matter history linking source verification, fail-closed drift and re-anchor attempts."
      })
    )
) {}

export declare namespace VerifiedSpanHistory {
  /**
   * Encoded representation of {@link VerifiedSpanHistory}.
   *
   * @see {@link VerifiedSpanHistory} for the schema that checks the `attempts` field
   * @category models
   */
  export interface Encoded {
    readonly attempts: readonly [VerifiedSpanAttemptRecord.Encoded, ...ReadonlyArray<VerifiedSpanAttemptRecord.Encoded>]
  }
}

const runFields = {
  attemptId: VerifiedSpanAttemptId,
  attemptedAt: IsoDateTimeString,
  candidates: GroundedExtractionBatch,
  engine: VerifiedSpanEngine,
  source: SourceTextIdentity,
  sourceText: S.String
}

interface RunFieldsEncoded {
  readonly attemptId: VerifiedSpanAttemptId.Encoded
  readonly attemptedAt: string
  readonly candidates: ReadonlyArray<GroundedExtraction.Encoded>
  readonly engine: VerifiedSpanEngine.Encoded
  readonly source: SourceTextIdentity.Encoded
  readonly sourceText: string
}

/**
 * Initial candidate verification input with authorized matter and source identity and the canonical raw text, which
 * is never persisted.
 *
 * **Example** (Read the input's fields)
 *
 * ```ts
 * import { BeginVerifiedSpanHistoryInput } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * BeginVerifiedSpanHistoryInput.fields.matterRef !== undefined // => true
 * ```
 *
 * @see {@link BeginVerifiedSpanHistoryInput.Encoded} for the `expectedSource` and `matterRef` fields
 * @category models
 */
export class BeginVerifiedSpanHistoryInput extends S.Opaque<
  BeginVerifiedSpanHistoryInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ...runFields,
    expectedSource: SourceTextIdentity,
    matterRef: S.NonEmptyString
  }).pipe(
    $I.annotate("BeginVerifiedSpanHistoryInput", {
      description:
        "Initial candidate verification input with authorized matter and source identity and the canonical raw text, which is never persisted."
    })
  )
) {}

export declare namespace BeginVerifiedSpanHistoryInput {
  /**
   * Encoded representation of {@link BeginVerifiedSpanHistoryInput}.
   *
   * @see {@link BeginVerifiedSpanHistoryInput} for the schema that checks the `expectedSource` and `matterRef` fields
   * @category models
   */
  export interface Encoded extends RunFieldsEncoded {
    readonly expectedSource: SourceTextIdentity.Encoded
    readonly matterRef: string
  }
}

/**
 * Candidate verification continuation input whose matter, expected source, mode and predecessor come from history.
 *
 * **Example** (Read the input's fields)
 *
 * ```ts
 * import { ContinueVerifiedSpanHistoryInput } from "@beep/langextract/VerifiedSpan/VerifiedSpanModel"
 *
 * ContinueVerifiedSpanHistoryInput.fields.sourceText !== undefined // => true
 * ```
 *
 * @see {@link ContinueVerifiedSpanHistoryInput.Encoded} for the inherited run fields
 * @see {@link VerifiedSpanHistory} for the history that supplies the matter, expected source, mode and predecessor
 * @category models
 */
export class ContinueVerifiedSpanHistoryInput extends S.Opaque<
  ContinueVerifiedSpanHistoryInput,
  { readonly brand: unique symbol }
>()(
  S.Struct(runFields).pipe(
    $I.annotate("ContinueVerifiedSpanHistoryInput", {
      description:
        "Candidate verification continuation input whose matter, expected source, mode and predecessor come from history."
    })
  )
) {}

export declare namespace ContinueVerifiedSpanHistoryInput {
  /**
   * Encoded representation of {@link ContinueVerifiedSpanHistoryInput}.
   *
   * @see {@link ContinueVerifiedSpanHistoryInput} for the schema that checks the inherited run fields
   * @category models
   */
  export interface Encoded extends RunFieldsEncoded {}
}
