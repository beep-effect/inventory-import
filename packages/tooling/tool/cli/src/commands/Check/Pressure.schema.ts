/**
 * A refusal as the report measures it: which check, at which stage, in which harness, and the three times between
 * the mistake being written and the agent reading the refusal.
 *
 * **Details**
 *
 * `written` and `read` are none when that instant is not known. A refusal read from a CI job has no write: the commit
 * time is later than the write. Its read is when the tell sent the job's refusal lines to the owning session, and none
 * when the tell did not. The median is taken only over refusals that have both. `PressureHarness` is also the edit record's harness.
 *
 * @packageDocumentation
 */

import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { CensusSpan } from "../Ci/Census.schema.ts"
import { Sha256Hex } from "../Ci/PrePushWorkflows.schema.ts"

/**
 * Where a check refused
 *
 * @see {@link PressureStage.Encoded} for the input alternatives including `"edit"` and `"commit"`
 * @category models
 */
// literal-case: the stage words the report prints (edit, commit, push, ci)
export const PressureStage = LiteralKit(["edit", "commit", "push", "ci"]).pipe(
  $I.annotate("PressureStage", { description: "Where a check refused" })
)

export type PressureStage = typeof PressureStage.Type

export declare namespace PressureStage {
  /**
   * `PressureStage` as it is written.
   *
   * @see {@link PressureStage} for the schema that distinguishes the cases including `"edit"` and `"commit"`
   * @category models
   */
  export type Encoded = "edit" | "commit" | "push" | "ci"
}

/**
 * Which harness ran the check
 *
 * @see {@link PressureHarness.Encoded} for the input alternatives including `"claude-code"` and `"codex"`
 * @category models
 */
// literal-case: the harness words of the edit record and of BEEP_EDIT_HARNESS
export const PressureHarness = LiteralKit(["claude-code", "codex", "cursor", "junie", "grok", "antigravity"]).pipe(
  $I.annotate("PressureHarness", { description: "Which harness ran the check" })
)

export type PressureHarness = typeof PressureHarness.Type

export declare namespace PressureHarness {
  /**
   * `PressureHarness` as it is written.
   *
   * @see {@link PressureHarness} for the schema that distinguishes the cases including `"claude-code"` and `"codex"`
   * @category models
   */
  export type Encoded = "claude-code" | "codex" | "cursor" | "junie" | "grok" | "antigravity"
}

/**
 * A size in bytes a line holds as a number
 *
 * **Details**
 *
 * At most 2^53 - 1 bytes, so it is written back as it was read.
 *
 * @see {@link PeakBytes.Encoded} for the peak bytes supplied as a number
 * @category models
 */
export const PeakBytes = S.ByteSizeFromNumber.check(
  S.makeFilter((size: ByteSize.ByteSize) => O.isSome(ByteSize.toNumber(size)), {
    expected: "a size of at most 2^53 - 1 bytes"
  })
).pipe($I.annotate("PeakBytes", { description: "A size in bytes a line holds as a number" }))

export type PeakBytes = typeof PeakBytes.Type

export declare namespace PeakBytes {
  /**
   * `PeakBytes` as it is written.
   *
   * @see {@link PeakBytes} for the schema that checks the peak bytes supplied as a number
   * @category models
   */
  export type Encoded = number
}

/** A count of zero or more. */
const Count0 = S.Int.check(S.isGreaterThanOrEqualTo(0))

const instant = (description: string) =>
  S.DateTimeUtcFromString.pipe(S.annotateKey({ description }), S.OptionFromOptionalKey)

/**
 * Why a failed CI job failed, where its name does not say
 *
 * **Details**
 *
 * `Named` holds the package tasks that exited, such as `check` for the type check, `lint` or `test`. `Unknown` is a job
 * whose annotations could not be read, name no task, or may have lost one.
 *
 * @see {@link JobReason.Encoded} for the input alternatives tagged `Named` and `Unknown`
 * @category models
 */
export const JobReason = S.TaggedUnion({
  Named: {
    tasks: S.NonEmptyArray(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The package tasks that failed in the job, each once" })
    )
  },
  Unknown: {}
}).pipe($I.annotate("JobReason", { description: "Why a failed CI job failed, where its name does not say" }))

export type JobReason = typeof JobReason.Type

export declare namespace JobReason {
  /**
   * `JobReason` as it is written.
   *
   * @see {@link JobReason} for the schema that checks the cases tagged `Named` and `Unknown`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Named"; readonly tasks: readonly [string, ...ReadonlyArray<string>] }
    | { readonly _tag: "Unknown" }
}

/**
 * One refusal
 *
 * **Details**
 *
 * The check that refused, the stage it ran at, the harness when one ran it, and when the mistake was written, when
 * the check refused, and when the agent read that. A CI refusal leaves the harness and the write empty, and the read
 * too unless the tell sent it.
 *
 * @see {@link Refusal.Encoded} for fields such as `check` and `stage`
 * @category models
 */
export class Refusal extends S.Opaque<Refusal, { readonly brand: unique symbol }>()(
  S.Struct({
    check: S.NonEmptyString.pipe(S.annotateKey({ description: "The check that refused" })),
    stage: PressureStage.pipe(S.annotateKey({ description: "The stage the check ran at" })),
    harness: PressureHarness.pipe(
      S.annotateKey({ description: "The harness that ran the check; none for a refusal read from CI" }),
      S.OptionFromOptionalKey
    ),
    written: instant("When the mistake was written; none when that instant is not known"),
    refused: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the check refused" })),
    read: instant("When the agent read the refusal; none when that instant is not known"),
    jobId: S.Int.pipe(
      S.annotateKey({ description: "The failed job's id, when GitHub gave one; none for a refusal at the edit" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    reason: JobReason.pipe(
      S.annotateKey({ description: "Why the job failed; none when the check's name says enough" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("Refusal", { description: "One refusal" }))
) {}

export declare namespace Refusal {
  /**
   * `Refusal` as it is written.
   *
   * @see {@link Refusal} for the schema that checks fields such as `check` and `stage`
   * @category models
   */
  export interface Encoded {
    readonly check: string
    readonly stage: PressureStage.Encoded
    readonly harness?: PressureHarness.Encoded
    readonly written?: string
    readonly refused: string
    readonly read?: string
    readonly jobId?: number
    readonly reason?: JobReason.Encoded
  }
}

/**
 * How many of a window's late refusals one check accounts for
 *
 * @see {@link PressureShare.Encoded} for fields such as `check` and `count`
 * @category models
 */
export class PressureShare extends S.Opaque<PressureShare, { readonly brand: unique symbol }>()(
  S.Struct({
    check: S.NonEmptyString.pipe(S.annotateKey({ description: "The check" })),
    count: Count0.pipe(S.annotateKey({ description: "How many of the window's late refusals it accounts for" })),
    of: Count0.pipe(S.annotateKey({ description: "How many late refusals the window holds" }))
  }).pipe($I.annotate("PressureShare", { description: "How many of a window's late refusals one check accounts for" }))
) {}

export declare namespace PressureShare {
  /**
   * `PressureShare` as it is written.
   *
   * @see {@link PressureShare} for the schema that checks fields such as `check` and `count`
   * @category models
   */
  export interface Encoded {
    readonly check: string
    readonly count: number
    readonly of: number
  }
}

/**
 * A part of one edit call that the record times
 *
 * @see {@link EditStage.Encoded} for the input alternatives including `"Fix"` and `"Advice"`
 * @category models
 */
export const EditStage = LiteralKit(["Fix", "Format", "Laws", "Types", "Advice"]).pipe(
  $I.annotate("EditStage", { description: "A part of one edit call that the record times" })
)

export type EditStage = typeof EditStage.Type

export declare namespace EditStage {
  /**
   * `EditStage` as it is written.
   *
   * @see {@link EditStage} for the schema that distinguishes the cases including `"Fix"` and `"Advice"`
   * @category models
   */
  export type Encoded = "Fix" | "Format" | "Laws" | "Types" | "Advice"
}

const duration = (description: string) =>
  S.DurationFromMillis.pipe(S.annotateKey({ description }), S.OptionFromOptionalKey)

/**
 * One response per refused edit, or one unlinked CI failure
 *
 * **Details**
 *
 * The first useful law in reply order wins. For a generic or unclassified reply the first refusing
 * law gives the group, with no claim that it gave a correction.
 *
 * @see {@link FirstDiagnostic.Encoded} for the `refusal` and `useful` fields
 * @category models
 */
export class FirstDiagnostic extends S.Opaque<FirstDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    refusal: Refusal.pipe(S.annotateKey({ description: "The selected law or unlinked job" })),
    useful: S.Boolean.pipe(
      S.annotateKey({
        description: "True for a mistake with a correction, false for a generic refusal, absent when unknown"
      }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("FirstDiagnostic", { description: "One response per refused edit, or one unlinked CI failure" }))
) {}

export declare namespace FirstDiagnostic {
  /**
   * A reply without any of the edited text.
   *
   * @see {@link FirstDiagnostic} for the schema that checks the `refusal` and `useful` fields
   * @category models
   */
  export interface Encoded {
    readonly refusal: Refusal.Encoded
    readonly useful?: boolean
  }
}

/**
 * Times of useful replies and the excluded observations
 *
 * @see {@link DiagnosticTiming.Encoded} for fields such as `samples` and `generic`
 * @category models
 */
export class DiagnosticTiming extends S.Opaque<DiagnosticTiming, { readonly brand: unique symbol }>()(
  S.Struct({
    samples: Count0.pipe(S.annotateKey({ description: "Useful replies with a measured delay" })),
    generic: Count0.pipe(S.annotateKey({ description: "Refusals with no actionable finding" })),
    unknown: Count0.pipe(S.annotateKey({ description: "Refusals without enough evidence to measure" })),
    median: duration("Nearest-rank median in milliseconds, absent for an empty sample"),
    p90: duration("Nearest-rank 90th percentile in milliseconds, absent for an empty sample")
  }).pipe($I.annotate("DiagnosticTiming", { description: "Times of useful replies and the excluded observations" }))
) {}

export declare namespace DiagnosticTiming {
  /**
   * Durations in milliseconds for one population.
   *
   * @see {@link DiagnosticTiming} for the schema that checks fields such as `samples` and `generic`
   * @category models
   */
  export interface Encoded {
    readonly samples: number
    readonly generic: number
    readonly unknown: number
    readonly median?: number
    readonly p90?: number
  }
}

/**
 * One percentile of late refusals, where an unknown write counts as over the limit
 *
 * **Details**
 *
 * `Known` is a measured time from the write to the read. `Over` means the rank falls on a refusal missing its write or
 * its read, so all that can be said is that it counts as longer than the limit. `NoRefusal` is an empty group.
 *
 * @see {@link LateTime.Encoded} for the input alternatives tagged `NoRefusal`, `Known` and `Over`
 * @category models
 */
export const LateTime = S.TaggedUnion({
  NoRefusal: {},
  Known: {
    time: S.DurationFromMillis.pipe(S.annotateKey({ description: "The measured time at the rank, in milliseconds" }))
  },
  Over: {
    limit: S.DurationFromMillis.pipe(
      S.annotateKey({ description: "The limit the unknown time counts as passing, in milliseconds" })
    )
  }
}).pipe(
  $I.annotate("LateTime", {
    description: "One percentile of late refusals, where an unknown write counts as over the limit"
  })
)

export type LateTime = typeof LateTime.Type

export declare namespace LateTime {
  /**
   * `LateTime` as it is written.
   *
   * @see {@link LateTime} for the schema that checks the cases tagged `NoRefusal`, `Known` and `Over`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "NoRefusal" }
    | { readonly _tag: "Known"; readonly time: number }
    | { readonly _tag: "Over"; readonly limit: number }
}

/**
 * One group of late refusals: where they were caught, and how long they took to be read
 *
 * **Details**
 *
 * `beforePush` and `onlyCi` add up to every refusal of the group. No CI refusal is linked to an earlier edit, so one
 * mistake refused at both places counts in both.
 *
 * @see {@link LateReading.Encoded} for fields such as `beforePush` and `onlyCi`
 * @category models
 */
export class LateReading extends S.Opaque<LateReading, { readonly brand: unique symbol }>()(
  S.Struct({
    beforePush: Count0.pipe(S.annotateKey({ description: "Refusals at the edit, the commit or the push" })),
    onlyCi: Count0.pipe(S.annotateKey({ description: "Refusals read from a CI job" })),
    timed: Count0.pipe(S.annotateKey({ description: "Refusals with both a write and a read" })),
    p90Rank: Count0.pipe(
      S.annotateKey({ description: "The nearest rank the 90th percentile falls on; zero for an empty group" })
    ),
    median: LateTime.pipe(S.annotateKey({ description: "The nearest-rank median over the whole group" })),
    p90: LateTime.pipe(S.annotateKey({ description: "The nearest-rank 90th percentile over the whole group" }))
  }).pipe(
    $I.annotate("LateReading", {
      description: "One group of late refusals: where they were caught, and how long they took to be read"
    })
  )
) {}

export declare namespace LateReading {
  /**
   * `LateReading` as it is written.
   *
   * @see {@link LateReading} for the schema that checks fields such as `beforePush` and `onlyCi`
   * @category models
   */
  export interface Encoded {
    readonly beforePush: number
    readonly onlyCi: number
    readonly timed: number
    readonly p90Rank: number
    readonly median: LateTime.Encoded
    readonly p90: LateTime.Encoded
  }
}

/**
 * The refusals of one window, and the late checks' median and 90th percentile
 *
 * **Details**
 *
 * `every` reads all late refusals. `answerable` reads only those that could have been refused before a push: by the
 * check's name, or by the reason of a job whose name does not say, with an unknown reason counted in. In both, a
 * refusal missing its write or its read counts as over the limit. `lateComplete` and `lateIncomplete` count the late
 * refusals with both ends and without. `editP95` and
 * `editPeak` are every edit call in the window, refused or not: the 95th percentile of the call's time, and the
 * highest peak memory the record holds.
 *
 * @see {@link PressureReport.Encoded} for fields such as `diagnostics` and `useful`
 * @category models
 */
export class PressureReport extends S.Opaque<PressureReport, { readonly brand: unique symbol }>()(
  S.Struct({
    diagnostics: S.Array(FirstDiagnostic).pipe(
      S.annotateKey({ description: "One response per refused edit and each unlinked CI failure" })
    ),
    useful: DiagnosticTiming.pipe(S.annotateKey({ description: "All first useful replies" })),
    lateUseful: DiagnosticTiming.pipe(S.annotateKey({ description: "First replies for checks on the late list" })),
    byCheck: S.Array(
      S.Struct({
        check: S.NonEmptyString.pipe(S.annotateKey({ description: "The first useful law or fallback check" })),
        harness: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness, unknown or ci" })),
        timing: DiagnosticTiming.pipe(S.annotateKey({ description: "The group's useful replies and exclusions" }))
      })
    ).pipe(S.annotateKey({ description: "Samples and times by check and harness" })),
    refusals: S.Array(Refusal).pipe(S.annotateKey({ description: "Each refusal in the window, oldest first" })),
    lateComplete: Count0.pipe(S.annotateKey({ description: "Late refusals with both a write and a read" })),
    lateIncomplete: Count0.pipe(
      S.annotateKey({ description: "Late refusals missing the write or the read, counted as over the limit" })
    ),
    every: LateReading.pipe(S.annotateKey({ description: "All late refusals" })),
    answerable: LateReading.pipe(
      S.annotateKey({ description: "The late refusals that could have been refused before a push" })
    ),
    shares: S.Array(PressureShare).pipe(
      S.annotateKey({ description: "Each late check's count of the window's late refusals, the largest first" })
    ),
    byDigest: S.Array(
      S.Struct({
        hookDigest: Sha256Hex.pipe(
          S.annotateKey({ description: "Hook version across all harnesses, absent if unconfirmed" }),
          S.OptionFromOptionalKey
        ),
        editCalls: Count0.pipe(S.annotateKey({ description: "File records for this version" })),
        editP95: duration("Nearest-rank 95th percentile of call times"),
        peakP95: PeakBytes.pipe(
          S.annotateKey({ description: "Nearest-rank 95th percentile of measured peaks" }),
          S.OptionFromOptionalKey
        ),
        startMedian: PeakBytes.pipe(
          S.annotateKey({ description: "Median measured resident size at hook entry" }),
          S.OptionFromOptionalKey
        ),
        stages: S.Array(
          S.Struct({
            stage: EditStage.pipe(S.annotateKey({ description: "The part of the call" })),
            samples: Count0.pipe(S.annotateKey({ description: "File records that ran and timed this part" })),
            p95: duration("Nearest-rank 95th percentile of the part's times")
          }).pipe(S.annotateKey({ description: "The time of one part of the hook" }))
        ).pipe(S.annotateKey({ description: "Times by part of the call, in the order they run" })),
        programsBuilt: Count0.pipe(
          S.annotateKey({ description: "File records whose schema advice built a TypeScript program" })
        ),
        programsKnown: Count0.pipe(
          S.annotateKey({ description: "File records that say whether one was built, which older records do not" })
        ),
        bySize: S.Array(
          S.Struct({
            band: S.NonEmptyString.pipe(S.annotateKey({ description: "Range of original file sizes" })),
            samples: Count0.pipe(S.annotateKey({ description: "Measured peaks in this range" })),
            peakP95: PeakBytes.pipe(
              S.annotateKey({ description: "95th percentile of peaks in this range" }),
              S.OptionFromOptionalKey
            )
          }).pipe(S.annotateKey({ description: "Peak cost for one file size range" }))
        ).pipe(S.annotateKey({ description: "Peak costs grouped by file size, including unknown sizes" }))
      }).pipe(S.annotateKey({ description: "One hook version across harnesses" }))
    ).pipe(S.annotateKey({ description: "The edit ceiling and memory readings by hook version" })),
    byHook: S.Array(
      S.Struct({
        hookDigest: Sha256Hex.pipe(
          S.annotateKey({ description: "Digest shared by the invoking and judging hooks, absent if unconfirmed" }),
          S.OptionFromOptionalKey
        ),
        harness: PressureHarness.pipe(
          S.annotateKey({ description: "The calling harness when known" }),
          S.OptionFromOptionalKey
        ),
        editCalls: Count0.pipe(S.annotateKey({ description: "Calls for this hook and harness" })),
        editP95: duration("The 95th percentile of this group's call times"),
        editPeak: PeakBytes.pipe(
          S.annotateKey({ description: "Largest recorded process peak in this group" }),
          S.OptionFromOptionalKey
        )
      })
    ).pipe(S.annotateKey({ description: "Edit costs by hook implementation and harness, including unknowns" })),
    editCalls: Count0.pipe(S.annotateKey({ description: "Edit calls in the window, whatever they ended as" })),
    editP95: duration("The 95th percentile of those calls' time; none when the window has no edit call"),
    editPeak: PeakBytes.pipe(
      S.annotateKey({ description: "The highest peak memory an edit call recorded; none when none was measured" }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("PressureReport", {
      description: "The refusals of one window, and the late checks' median and 90th percentile"
    })
  )
) {}

export declare namespace PressureReport {
  /**
   * `PressureReport` as it is written.
   *
   * @see {@link PressureReport} for the schema that checks fields such as `diagnostics` and `useful`
   * @category models
   */
  export interface Encoded {
    readonly diagnostics: ReadonlyArray<FirstDiagnostic.Encoded>
    readonly useful: DiagnosticTiming.Encoded
    readonly lateUseful: DiagnosticTiming.Encoded
    readonly byCheck: ReadonlyArray<{
      readonly check: string
      readonly harness: string
      readonly timing: DiagnosticTiming.Encoded
    }>
    readonly refusals: ReadonlyArray<Refusal.Encoded>
    readonly lateComplete: number
    readonly lateIncomplete: number
    readonly every: LateReading.Encoded
    readonly answerable: LateReading.Encoded
    readonly shares: ReadonlyArray<PressureShare.Encoded>
    readonly byDigest: ReadonlyArray<{
      readonly hookDigest?: Sha256Hex.Encoded
      readonly editCalls: number
      readonly editP95?: number
      readonly peakP95?: number
      readonly startMedian?: number
      readonly stages: ReadonlyArray<{
        readonly stage: EditStage.Encoded
        readonly samples: number
        readonly p95?: number
      }>
      readonly programsBuilt: number
      readonly programsKnown: number
      readonly bySize: ReadonlyArray<{ readonly band: string; readonly samples: number; readonly peakP95?: number }>
    }>
    readonly byHook: ReadonlyArray<{
      readonly hookDigest?: Sha256Hex.Encoded
      readonly harness?: PressureHarness.Encoded
      readonly editCalls: number
      readonly editP95?: number
      readonly editPeak?: number
    }>
    readonly editCalls: number
    readonly editP95?: number
    readonly editPeak?: number
  }
}

const lateSample = LiteralKit([
  "OpenWindow",
  "PartialCensus",
  "TooFewCalls",
  "TooFewTimedLate",
  "NoUsefulReplies",
  "NoUsefulLateReplies",
  "Measured"
]).pipe($I.annotate("LateSample", { description: "Whether a window holds enough runs to read late timings from" }))

/**
 * A window's report, and whether every run in the window was read
 *
 * **Details**
 *
 * `complete` is false when the census's budget left runs unread. The median of a partial window is withheld: part of
 * the runs would read as the whole. `note` says what was left. `sample` says whether the window has ended, was read
 * whole and holds enough runs, whatever its length. A measured sample still needs its coverage, percentiles and cost
 * reviewed.
 *
 * @see {@link PressureTake.Encoded} for fields such as `repository` and `span`
 * @see {@link PressureReport} for the report produced from the sample
 * @category models
 */
export class PressureTake extends S.Opaque<PressureTake, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: S.NonEmptyString.pipe(S.annotateKey({ description: "Repository whose CI runs were read" })),
    span: CensusSpan.pipe(S.annotateKey({ description: "Requested window after resolving defaults" })),
    asOf: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the census began" })),
    sample: lateSample.pipe(S.annotateKey({ description: "Whether this window can supply late timings" })),
    report: PressureReport.pipe(S.annotateKey({ description: "The window's report" })),
    complete: S.Boolean.pipe(S.annotateKey({ description: "Whether every run in the window was read" })),
    note: S.String.pipe(
      S.annotateKey({ description: "Why the window is partial; none when it was read whole" }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("PressureTake", { description: "A window's report, and whether every run in the window was read" })
  )
) {
  static readonly FromJson = S.fromJsonString(PressureTake).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace PressureTake {
  /**
   * `PressureTake` as it is written.
   *
   * @see {@link PressureTake} for the schema that checks fields such as `repository` and `span`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly span: CensusSpan.Encoded
    readonly asOf: string
    readonly sample:
      | "OpenWindow"
      | "PartialCensus"
      | "TooFewCalls"
      | "TooFewTimedLate"
      | "NoUsefulReplies"
      | "NoUsefulLateReplies"
      | "Measured"
    readonly report: PressureReport.Encoded
    readonly complete: boolean
    readonly note?: string
  }
}
