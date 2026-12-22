/**
 * A briefing exposes dated evidence references and coverage counts for one enrolled repository and subject.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepositoryName } from "./Common.schema.ts"
import { CommitId } from "./Outcome.schema.ts"
import { $I } from "./internal/identity.ts"

const BriefingSubjectKind = LiteralKit(["Package", "Skill"]).pipe(
  $I.annotate("BriefingSubjectKind", { description: "Whether a briefing covers a package or a skill" })
)
const BriefingEventKind = LiteralKit(["Revert", "DecisionAgainst", "QualityHold"]).pipe(
  $I.annotate("BriefingEventKind", { description: "The recorded outcome a briefing cites" })
)
const BriefingLinkOrigin = LiteralKit(["Stated", "Inferred"]).pipe(
  $I.annotate("BriefingLinkOrigin", { description: "How the record associates an event with its subject" })
)

const subjectName = S.String.check(S.isPattern(/^[@A-Za-z0-9_][@A-Za-z0-9_./-]{0,159}$/))
const evidenceReference = S.String.check(S.isPattern(/^[A-Za-z0-9_-][A-Za-z0-9_./:#-]{0,255}$/))

/**
 * The package or skill the briefing covers
 *
 * @see {@link BriefingSubject.Encoded} for the `kind` and `name` fields
 * @category models
 */
export class BriefingSubject extends S.Opaque<BriefingSubject, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: BriefingSubjectKind.pipe(S.annotateKey({ description: "The subject kind" })),
    name: subjectName.pipe(S.annotateKey({ description: "The package or skill identifier" }))
  }).pipe($I.annotate("BriefingSubject", { description: "The package or skill the briefing covers" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(BriefingSubject)
  static readonly equivalence = S.toEquivalence(BriefingSubject)
  static readonly FromJson = S.fromJsonString(BriefingSubject).pipe(
    withStatics((codec) => ({
      decodeOption: S.decodeOption(codec)
    }))
  )
}

export declare namespace BriefingSubject {
  /**
   * A briefing subject on the wire.
   *
   * @see {@link BriefingSubject} for the schema that checks the `kind` and `name` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Package" | "Skill"
    readonly name: string
  }
}

/**
 * Subjects read in the session and coverage of its recorded tool calls
 *
 * @see {@link SessionBriefingReads.Encoded} for the `subjects` and `complete` fields
 * @category models
 */
export class SessionBriefingReads extends S.Opaque<SessionBriefingReads, { readonly brand: unique symbol }>()(
  S.Struct({
    subjects: S.Array(BriefingSubject.pipe(S.annotateKey({ description: "A successfully read briefing" }))).pipe(
      S.annotateKey({ description: "The subjects confirmed by the session's recorded calls" })
    ),
    complete: S.Boolean.pipe(S.annotateKey({ description: "Whether the available call evidence was readable" }))
  }).pipe(
    $I.annotate("SessionBriefingReads", {
      description: "Subjects read in the session and coverage of its recorded tool calls"
    })
  )
) {}

export declare namespace SessionBriefingReads {
  /**
   * The subjects and coverage recorded on disk.
   *
   * @see {@link SessionBriefingReads} for the schema that checks the `subjects` and `complete` fields
   * @category models
   */
  export interface Encoded {
    readonly subjects: ReadonlyArray<BriefingSubject.Encoded>
    readonly complete: boolean
  }
}

/**
 * A dated outcome with an evidence reference
 *
 * @see {@link BriefingEvent.Encoded} for fields such as `kind` and `at`
 * @category models
 */
export class BriefingEvent extends S.Opaque<BriefingEvent, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: BriefingEventKind.pipe(S.annotateKey({ description: "The recorded outcome" })),
    at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the source recorded the outcome" })),
    reference: evidenceReference.pipe(
      S.annotateKey({ description: "The commit, decision file or private receipt to verify" })
    )
  }).pipe($I.annotate("BriefingEvent", { description: "A dated outcome with an evidence reference" }))
) {
  static readonly decodeOption = S.decodeOption(BriefingEvent)
  static readonly decodeUnknownOption = S.decodeUnknownOption(BriefingEvent)
}

export declare namespace BriefingEvent {
  /**
   * A briefing event on the wire.
   *
   * @see {@link BriefingEvent} for the schema that checks fields such as `kind` and `at`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Revert" | "DecisionAgainst" | "QualityHold"
    readonly at: string
    readonly reference: string
  }
}

/**
 * An outcome and its proposed subject before admission to the briefing
 *
 * @see {@link BriefingCandidate.Encoded} for fields such as `repository` and `subject`
 * @see {@link Briefing} for the briefing that lists admitted events
 * @category models
 */
export class BriefingCandidate extends S.Opaque<BriefingCandidate, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: RepositoryName.pipe(
      S.annotateKey({ description: "The enrolled repository that recorded the outcome" })
    ),
    subject: BriefingSubject.pipe(S.annotateKey({ description: "The package or skill associated with the outcome" })),
    link: BriefingLinkOrigin.pipe(
      S.annotateKey({ description: "Whether the source names the association explicitly" })
    ),
    event: BriefingEvent.pipe(S.annotateKey({ description: "The recorded outcome" }))
  }).pipe(
    $I.annotate("BriefingCandidate", {
      description: "An outcome and its proposed subject before admission to the briefing"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(BriefingCandidate)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(BriefingCandidate)
}

export declare namespace BriefingCandidate {
  /**
   * A briefing candidate on the wire.
   *
   * @see {@link BriefingCandidate} for the schema that checks fields such as `repository` and `subject`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly subject: BriefingSubject.Encoded
    readonly link: "Stated" | "Inferred"
    readonly event: BriefingEvent.Encoded
  }
}

/**
 * Coverage gaps reported with the briefing
 *
 * @see {@link BriefingCoverage.Encoded} for the `unreadSessions` and `unlinkedMerges` fields
 * @category models
 */
export class BriefingCoverage extends S.Opaque<BriefingCoverage, { readonly brand: unique symbol }>()(
  S.Struct({
    unreadSessions: S.Natural.pipe(S.annotateKey({ description: "Recorded sessions the build could not read" })),
    unlinkedMerges: S.Natural.pipe(S.annotateKey({ description: "Merges without a recorded link to a session" }))
  }).pipe($I.annotate("BriefingCoverage", { description: "Coverage gaps reported with the briefing" }))
) {}

export declare namespace BriefingCoverage {
  /**
   * Briefing coverage on the wire.
   *
   * @see {@link BriefingCoverage} for the schema that checks the `unreadSessions` and `unlinkedMerges` fields
   * @category models
   */
  export interface Encoded {
    readonly unreadSessions: number
    readonly unlinkedMerges: number
  }
}

/**
 * The dated events and coverage for one briefing
 *
 * @see {@link Briefing.Encoded} for fields such as `repository` and `subject`
 * @category models
 */
export class Briefing extends S.Opaque<Briefing, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: RepositoryName.pipe(S.annotateKey({ description: "The enrolled repository the briefing covers" })),
    subject: BriefingSubject.pipe(S.annotateKey({ description: "The package or skill the briefing covers" })),
    through: CommitId.pipe(S.annotateKey({ description: "The latest repository commit considered" })),
    builtAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the briefing was built" })),
    events: S.Array(BriefingEvent.pipe(S.annotateKey({ description: "One admitted outcome" }))).pipe(
      S.annotateKey({ description: "The admitted outcomes" })
    ),
    eventCount: S.Natural.pipe(S.annotateKey({ description: "How many admitted outcomes this briefing contains" })),
    coverage: BriefingCoverage.pipe(S.annotateKey({ description: "What the build could not see" }))
  }).pipe($I.annotate("Briefing", { description: "The dated events and coverage for one briefing" }))
) {
  static readonly decodeEffect = S.decodeEffect(Briefing)
  static readonly encodeEffect = S.encodeEffect(Briefing)
  static readonly FromJson = S.fromJsonString(Briefing).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      decodeOption: S.decodeOption(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Briefing {
  /**
   * A briefing on the wire.
   *
   * @see {@link Briefing} for the schema that checks fields such as `repository` and `subject`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly subject: BriefingSubject.Encoded
    readonly through: string
    readonly builtAt: string
    readonly events: ReadonlyArray<BriefingEvent.Encoded>
    readonly eventCount: number
    readonly coverage: BriefingCoverage.Encoded
  }
}

/**
 * The subject inventory and outcome references from main
 *
 * @see {@link BriefingEvidence.Encoded} for fields such as `through` and `subjects`
 * @category models
 */
export class BriefingEvidence extends S.Opaque<BriefingEvidence, { readonly brand: unique symbol }>()(
  S.Struct({
    through: CommitId.pipe(S.annotateKey({ description: "The pinned main commit" })),
    subjects: S.Array(BriefingSubject.pipe(S.annotateKey({ description: "One package or skill" }))).pipe(
      S.annotateKey({ description: "The subject inventory at that commit" })
    ),
    candidates: S.Array(BriefingCandidate.pipe(S.annotateKey({ description: "One source outcome" }))).pipe(
      S.annotateKey({ description: "The outcomes associated with subjects" })
    )
  }).pipe($I.annotate("BriefingEvidence", { description: "The subject inventory and outcome references from main" }))
) {
  static readonly FromJson = S.fromJsonString(BriefingEvidence).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace BriefingEvidence {
  /**
   * The pinned evidence on the wire.
   *
   * @see {@link BriefingEvidence} for the schema that checks fields such as `through` and `subjects`
   * @category models
   */
  export interface Encoded {
    readonly through: string
    readonly subjects: ReadonlyArray<BriefingSubject.Encoded>
    readonly candidates: ReadonlyArray<BriefingCandidate.Encoded>
  }
}

/**
 * Build a briefing from the stated links for this repository and subject.
 *
 * @category constructors
 */
export const buildBriefing = (input: {
  readonly repository: RepositoryName
  readonly subject: Briefing["subject"]
  readonly through: CommitId
  readonly builtAt: Briefing["builtAt"]
  readonly candidates: BriefingEvidence["candidates"]
  readonly coverage: Briefing["coverage"]
}): Briefing => {
  const { candidates, ...stamp } = input
  const events = A.filterMap(candidates, (candidate) =>
    candidate.repository === stamp.repository &&
    BriefingLinkOrigin.is.Stated(candidate.link) &&
    BriefingSubject.equivalence(candidate.subject, stamp.subject)
      ? Result.succeed(candidate.event)
      : Result.failVoid
  )
  return Briefing.make({ ...stamp, events, eventCount: events.length })
}
