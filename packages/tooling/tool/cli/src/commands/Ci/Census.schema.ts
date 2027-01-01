/**
 * What `ci census` reads and what it finds, as schemas: a run of a workflow and a job of one as GitHub's API gives them,
 * the window of time read, a page of each listing, and the census itself: each event's runs and how they ended, each
 * job's wait for a runner and its work, and the time from a run being made to each required name's answer.
 *
 * **Details**
 *
 * The wire schemas keep GitHub's own keys (`created_at`, `run_attempt`) and decode its times into `DateTime.Utc`. A
 * time spread is `Option<Duration>` at p50 and p95, none when nothing was measured; on the JSON side it is whole
 * milliseconds or `null`.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * An event ci.yml runs on: a pull request, a merge group or a push
 *
 * **Details**
 *
 * The census counts these three; a run of any other event is counted apart.
 *
 * @see {@link CiEvent.Encoded} for the input alternatives including `"pull_request"` and `"merge_group"`
 * @category models
 */
// literal-case: GitHub's event names, as its API writes them
export const CiEvent = LiteralKit(["pull_request", "merge_group", "push"]).pipe(
  $I.annotate("CiEvent", { description: "An event ci.yml runs on: a pull request, a merge group or a push" })
)

export type CiEvent = typeof CiEvent.Type

export declare namespace CiEvent {
  /**
   * `CiEvent` as GitHub writes it.
   *
   * @see {@link CiEvent} for the schema that distinguishes the cases including `"pull_request"` and `"merge_group"`
   * @category models
   */
  export type Encoded = "pull_request" | "merge_group" | "push"
}

/**
 * An event a workflow the census counts runs on
 *
 * **Details**
 *
 * `workflow_run` is GitHub's word for a run started by another workflow's end, as the documentation's reference point is
 * after a green push.
 *
 * @see {@link CensusEvent.Encoded} for the input alternatives including `"push"` and `"workflow_run"`
 * @see {@link CiEvent} for the three of them `ci.yml` is counted on
 * @category models
 */
// literal-case: GitHub's event names, as its API writes them
export const CensusEvent = LiteralKit(["pull_request", "merge_group", "push", "workflow_run"]).pipe(
  $I.annotate("CensusEvent", { description: "An event a workflow the census counts runs on" })
)

export type CensusEvent = typeof CensusEvent.Type

export declare namespace CensusEvent {
  /**
   * `CensusEvent` as GitHub writes it.
   *
   * @see {@link CensusEvent} for the schema that distinguishes the cases including `"push"` and `"workflow_run"`
   * @category models
   */
  export type Encoded = "pull_request" | "merge_group" | "push" | "workflow_run"
}

/**
 * A workflow the census counts
 *
 * **Details**
 *
 * The file's name in the folder of workflows: the checks of a change, the hold a pull request can be given, Fallow's
 * push to main and the documentation's reference point.
 *
 * @see {@link CensusWorkflow.Encoded} for the input alternatives including `"ci.yml"` and `"hold.yml"`
 * @category models
 */
// literal-case: the files' names
export const CensusWorkflow = LiteralKit(["ci.yml", "hold.yml", "fallow.yml", "reference.yml"]).pipe(
  $I.annotate("CensusWorkflow", { description: "A workflow the census counts" })
)

export type CensusWorkflow = typeof CensusWorkflow.Type

export declare namespace CensusWorkflow {
  /**
   * `CensusWorkflow` as its file is named.
   *
   * @see {@link CensusWorkflow} for the schema that distinguishes the cases including `"ci.yml"` and `"hold.yml"`
   * @category models
   */
  export type Encoded = "ci.yml" | "hold.yml" | "fallow.yml" | "reference.yml"
}

/**
 * How a run or a job of GitHub Actions ended
 *
 * @see {@link Conclusion.Encoded} for the input alternatives including `"success"` and `"failure"`
 * @category models
 */
// literal-case: GitHub's conclusions, as its API writes them
export const Conclusion = LiteralKit([
  "success",
  "failure",
  "neutral",
  "cancelled",
  "skipped",
  "timed_out",
  "action_required",
  "stale",
  "startup_failure"
]).pipe($I.annotate("Conclusion", { description: "How a run or a job of GitHub Actions ended" }))

export type Conclusion = typeof Conclusion.Type

export declare namespace Conclusion {
  /**
   * `Conclusion` as GitHub writes it.
   *
   * @see {@link Conclusion} for the schema that distinguishes the cases including `"success"` and `"failure"`
   * @category models
   */
  export type Encoded =
    | "success"
    | "failure"
    | "neutral"
    | "cancelled"
    | "skipped"
    | "timed_out"
    | "action_required"
    | "stale"
    | "startup_failure"
}

const conclusion = Conclusion.pipe(
  S.annotateKey({ description: "How it ended; null while it has not" }),
  S.OptionFromNullOr
)

/**
 * A run of a workflow
 *
 * **Details**
 *
 * A run as `actions/workflows/<file>/runs` lists it. `run_attempt` is above 1 for a run started again; the listing
 * shows its latest attempt.
 *
 * @see {@link WorkflowRun.Encoded} for fields such as `id` and `event`
 * @category models
 */
export class WorkflowRun extends S.Opaque<WorkflowRun, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(S.annotateKey({ description: "The run's id" })),
    event: S.String.pipe(S.annotateKey({ description: "The event that made the run" })),
    conclusion,
    head_branch: S.String.pipe(
      S.annotateKey({ description: "The branch the run checked; null for a run of no branch" }),
      S.OptionFromNullOr
    ),
    head_sha: S.String.pipe(
      S.annotateKey({ description: "The commit the run checked; absent in older caches" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    run_attempt: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "Which attempt of the run this is, from 1" })
    ),
    created_at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the run was made" }))
  }).pipe($I.annotate("WorkflowRun", { description: "A run of a workflow" }))
) {}

export declare namespace WorkflowRun {
  /**
   * `WorkflowRun` on the wire.
   *
   * @see {@link WorkflowRun} for the schema that checks fields such as `id` and `event`
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly event: string
    readonly conclusion: Conclusion.Encoded | null
    readonly head_branch: string | null
    readonly head_sha?: string
    readonly run_attempt: number
    readonly created_at: string
  }
}

/**
 * A job of a run
 *
 * **Details**
 *
 * A job as `actions/runs/<id>/jobs` lists it: made when its run reached it, started when a runner took it, completed
 * when it ended.
 *
 * @see {@link WorkflowJob.Encoded} for fields such as `name` and `conclusion`
 * @category models
 */
export class WorkflowJob extends S.Opaque<WorkflowJob, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(
      S.annotateKey({ description: "The job's id, which is also its check run's; absent in older caches" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    name: S.String.pipe(S.annotateKey({ description: "The job's name, as the list of checks shows it" })),
    conclusion,
    runner_id: S.Int.pipe(
      S.annotateKey({ description: "The assigned runner, zero or null if unassigned, absent in older caches" }),
      S.OptionFromNullOr,
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    began_step: S.Boolean.pipe(
      S.annotateKey({ description: "Whether one of its steps began; absent in older caches" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    created_at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the job was made" })),
    started_at: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When a runner took the job; null before" }),
      S.OptionFromNullOr
    ),
    completed_at: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When the job ended; null before" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("WorkflowJob", { description: "A job of a run" }))
) {}

export declare namespace WorkflowJob {
  /**
   * `WorkflowJob` on the wire.
   *
   * @see {@link WorkflowJob} for the schema that checks fields such as `name` and `conclusion`
   * @category models
   */
  export interface Encoded {
    readonly id?: number
    readonly name: string
    readonly conclusion: Conclusion.Encoded | null
    readonly created_at: string
    readonly runner_id?: number | null
    readonly began_step?: boolean
    readonly started_at: string | null
    readonly completed_at: string | null
  }
}

/**
 * A page of the run listing
 *
 * @see {@link RunsPage.Encoded} for the `total_count` and `workflow_runs` fields
 * @category models
 */
export class RunsPage extends S.Opaque<RunsPage, { readonly brand: unique symbol }>()(
  S.Struct({
    total_count: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many runs GitHub says the query matches" })
    ),
    workflow_runs: S.Array(WorkflowRun).pipe(S.annotateKey({ description: "The runs on this page" }))
  }).pipe($I.annotate("RunsPage", { description: "A page of the run listing" }))
) {
  /** One page as a line of JSON, as `gh api --paginate --jq 'tojson'` prints it. */
  static readonly FromJson = S.fromJsonString(RunsPage).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

export declare namespace RunsPage {
  /**
   * `RunsPage` on the wire.
   *
   * @see {@link RunsPage} for the schema that checks the `total_count` and `workflow_runs` fields
   * @category models
   */
  export interface Encoded {
    readonly total_count: number
    readonly workflow_runs: ReadonlyArray<WorkflowRun.Encoded>
  }
}

/**
 * A page of a run's jobs
 *
 * @see {@link JobsPage.Encoded} for the `jobs` field
 * @category models
 */
export class JobsPage extends S.Opaque<JobsPage, { readonly brand: unique symbol }>()(
  S.Struct({
    jobs: S.Array(WorkflowJob).pipe(S.annotateKey({ description: "The jobs on this page" }))
  }).pipe($I.annotate("JobsPage", { description: "A page of a run's jobs" }))
) {
  /** One page as a line of JSON: as `gh api --paginate --jq 'tojson'` prints it, and as the census's cache keeps it. */
  static readonly FromJson = S.fromJsonString(JobsPage).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace JobsPage {
  /**
   * `JobsPage` on the wire.
   *
   * @see {@link JobsPage} for the schema that checks the `jobs` field
   * @category models
   */
  export interface Encoded {
    readonly jobs: ReadonlyArray<WorkflowJob.Encoded>
  }
}

/**
 * A window of time
 *
 * **Details**
 *
 * The window of runs the census reads, by when each was made, both ends counted, to the second.
 *
 * @see {@link CensusSpan.Encoded} for the `since` and `until` fields
 * @category models
 */
export class CensusSpan extends S.Opaque<CensusSpan, { readonly brand: unique symbol }>()(
  S.Struct({
    since: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "The first instant of the window" })),
    until: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "The last instant of the window" }))
  }).pipe($I.annotate("CensusSpan", { description: "A window of time" }))
) {}

export declare namespace CensusSpan {
  /**
   * `CensusSpan` on the wire: two ISO 8601 instants.
   *
   * @see {@link CensusSpan} for the schema that checks the `since` and `until` fields
   * @category models
   */
  export interface Encoded {
    readonly since: string
    readonly until: string
  }
}

/**
 * The runs one listing gave for a window
 *
 * @see {@link SpanListing.Encoded} for fields such as `span` and `total`
 * @category models
 */
export class SpanListing extends S.Opaque<SpanListing, { readonly brand: unique symbol }>()(
  S.Struct({
    span: CensusSpan,
    total: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many runs GitHub says the window holds" })
    ),
    runs: S.Array(WorkflowRun).pipe(S.annotateKey({ description: "The runs the listing gave" }))
  }).pipe($I.annotate("SpanListing", { description: "The runs one listing gave for a window" }))
) {}

export declare namespace SpanListing {
  /**
   * `SpanListing` on the wire.
   *
   * @see {@link SpanListing} for the schema that checks fields such as `span` and `total`
   * @category models
   */
  export interface Encoded {
    readonly span: CensusSpan.Encoded
    readonly total: number
    readonly runs: ReadonlyArray<WorkflowRun.Encoded>
  }
}

/**
 * A run with its jobs
 *
 * @see {@link RunRead.Encoded} for the `run` and `jobs` fields
 * @category models
 */
export class RunRead extends S.Opaque<RunRead, { readonly brand: unique symbol }>()(
  S.Struct({
    run: WorkflowRun,
    jobs: S.Array(WorkflowJob).pipe(S.annotateKey({ description: "Its jobs, every page" }))
  }).pipe($I.annotate("RunRead", { description: "A run with its jobs" }))
) {}

export declare namespace RunRead {
  /**
   * `RunRead` on the wire.
   *
   * @see {@link RunRead} for the schema that checks the `run` and `jobs` fields
   * @category models
   */
  export interface Encoded {
    readonly run: WorkflowRun.Encoded
    readonly jobs: ReadonlyArray<WorkflowJob.Encoded>
  }
}

/**
 * A count a census reports: a whole number, never below zero, its key described as given.
 *
 * @category constructors
 */
export const count = (description: string) =>
  S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))

// A time a percentile gives: finite, which its JSON can hold. A generated one is drawn as whole milliseconds, so it
// is finite as made: left to the decoded `Duration`, half of the draws are infinite and the filter discards them.
const finiteTime = S.DurationFromMillis.annotate({
  toCodecArbitrary: () =>
    S.link<Duration.Duration>()(
      S.Int.check(S.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })),
      SchemaTransformation.durationFromMillis
    )
}).check(S.makeFilter((time: Duration.Duration) => Duration.isFinite(time), { expected: "a finite duration" }))

/**
 * A percentile a census reports: a finite time, none when nothing was measured, its key described as given; whole
 * milliseconds or `null` in JSON.
 *
 * @category constructors
 */
export const percentileKey = (description: string) =>
  finiteTime.pipe(S.annotateKey({ description }), S.OptionFromNullOr)

/**
 * A p50 and a p95
 *
 * **Details**
 *
 * Two nearest-rank percentiles of some times, none when none was measured; whole milliseconds or `null` in JSON.
 *
 * @see {@link Spread.Encoded} for the `p50` and `p95` fields
 * @category models
 */
export class Spread extends S.Opaque<Spread, { readonly brand: unique symbol }>()(
  S.Struct({
    p50: percentileKey("The median, nearest rank"),
    p95: percentileKey("The 95th percentile, nearest rank")
  }).pipe($I.annotate("Spread", { description: "A p50 and a p95" }))
) {}

export declare namespace Spread {
  /**
   * `Spread` on the wire: milliseconds, or `null` for none measured.
   *
   * @see {@link Spread} for the schema that checks the `p50` and `p95` fields
   * @category models
   */
  export interface Encoded {
    readonly p50: number | null
    readonly p95: number | null
  }
}

/**
 * How an event's runs ended
 *
 * @see {@link EventTally.Encoded} for fields such as `event` and `completed`
 * @category models
 */
export class EventTally extends S.Opaque<EventTally, { readonly brand: unique symbol }>()(
  S.Struct({
    event: CensusEvent.pipe(S.annotateKey({ description: "The event" })),
    completed: count("Its completed first attempts in the window"),
    success: count("Of those, how many concluded success"),
    failure: count("Of those, how many concluded failure"),
    cancelled: count("Of those, how many were cancelled"),
    other: count("Of those, how many ended any other way")
  }).pipe($I.annotate("EventTally", { description: "How an event's runs ended" }))
) {}

export declare namespace EventTally {
  /**
   * `EventTally` on the wire.
   *
   * @see {@link EventTally} for the schema that checks fields such as `event` and `completed`
   * @category models
   */
  export interface Encoded {
    readonly event: CensusEvent.Encoded
    readonly completed: number
    readonly success: number
    readonly failure: number
    readonly cancelled: number
    readonly other: number
  }
}

/**
 * A cancelled job that held a runner and began no step
 *
 * @see {@link UnbegunJob.Encoded} for the `run` and `held` fields
 * @category models
 */
export class UnbegunJob extends S.Opaque<UnbegunJob, { readonly brand: unique symbol }>()(
  S.Struct({
    run: S.Int.pipe(S.annotateKey({ description: "The run's id" })),
    held: percentileKey("How long it held its runner")
  }).pipe($I.annotate("UnbegunJob", { description: "A cancelled job that held a runner and began no step" }))
) {}

export declare namespace UnbegunJob {
  /**
   * `UnbegunJob` on the wire: `held` in milliseconds.
   *
   * @see {@link UnbegunJob} for the schema that checks the `run` and `held` fields
   * @category models
   */
  export interface Encoded {
    readonly run: number
    readonly held: number | null
  }
}

/**
 * A job's wait and work on one event
 *
 * **Details**
 *
 * The wait is a job's `started_at` less its `created_at`, the time it waited for a runner; the work is its
 * `completed_at` less its `started_at`. Both are measured over the jobs that were neither cancelled nor skipped and
 * have both times; the others are counted in `leftOut`. A job that held no runner did nothing on that run, so `noRunner`
 * counts those apart: a job without one in every run of an event was never started by it. A cancelled job's time on its runner is
 * no measure of its work, only the least it takes, so the longest is kept apart in `stopped`. One that began no step did
 * no work in that time, so it is named in `unbegun` instead.
 *
 * @see {@link JobTally.Encoded} for fields such as `event` and `name`
 * @see {@link WorkflowJob} for the job counted in this tally
 * @category models
 */
export class JobTally extends S.Opaque<JobTally, { readonly brand: unique symbol }>()(
  S.Struct({
    event: CensusEvent.pipe(S.annotateKey({ description: "The event" })),
    name: S.String.pipe(S.annotateKey({ description: "The job's name" })),
    runs: count("How many runs held the job"),
    leftOut: count("How many of those were cancelled, skipped or never ran, left out of the percentiles"),
    noRunner: count("How many of those left out held no runner: skipped, or cancelled while they waited for one"),
    stopped: percentileKey("The longest a cancelled one that began a step held its runner before it was stopped"),
    unbegun: S.Array(UnbegunJob).pipe(
      S.annotateKey({ description: "Those cancelled on a runner before a step began, by their run" })
    ),
    wait: Spread,
    work: Spread
  }).pipe($I.annotate("JobTally", { description: "A job's wait and work on one event" }))
) {}

export declare namespace JobTally {
  /**
   * `JobTally` on the wire.
   *
   * @see {@link JobTally} for the schema that checks fields such as `event` and `name`
   * @category models
   */
  export interface Encoded {
    readonly event: CensusEvent.Encoded
    readonly name: string
    readonly runs: number
    readonly leftOut: number
    readonly noRunner: number
    readonly stopped: number | null
    readonly unbegun: ReadonlyArray<UnbegunJob.Encoded>
    readonly wait: Spread.Encoded
    readonly work: Spread.Encoded
  }
}

/**
 * The time to a required name's answer on one event
 *
 * **Details**
 *
 * From the run's `created_at` to the job's `completed_at`, over the runs in which the job concluded success or
 * failure; a run in which it did not (cancelled, skipped, absent) is counted in `unanswered`.
 *
 * @see {@link AnswerTally.Encoded} for fields such as `event` and `name`
 * @see {@link WorkflowJob} for the individual jobs in a run
 * @see {@link WorkflowRun} for the run behind an answer
 * @category models
 */
export class AnswerTally extends S.Opaque<AnswerTally, { readonly brand: unique symbol }>()(
  S.Struct({
    event: CensusEvent.pipe(S.annotateKey({ description: "The event" })),
    name: S.String.pipe(S.annotateKey({ description: "The required name" })),
    answered: count("How many runs it answered, success or failure"),
    unanswered: count("How many runs it did not answer"),
    time: Spread
  }).pipe($I.annotate("AnswerTally", { description: "The time to a required name's answer on one event" }))
) {}

export declare namespace AnswerTally {
  /**
   * `AnswerTally` on the wire.
   *
   * @see {@link AnswerTally} for the schema that checks fields such as `event` and `name`
   * @category models
   */
  export interface Encoded {
    readonly event: CensusEvent.Encoded
    readonly name: string
    readonly answered: number
    readonly unanswered: number
    readonly time: Spread.Encoded
  }
}

/**
 * How main's pushes ended
 *
 * @see {@link MainTally.Encoded} for the `runs` and `failed` fields
 * @category models
 */
export class MainTally extends S.Opaque<MainTally, { readonly brand: unique symbol }>()(
  S.Struct({
    runs: count("The first attempts of push runs to main in the window"),
    failed: count("Of those, how many concluded failure")
  }).pipe($I.annotate("MainTally", { description: "How main's pushes ended" }))
) {}

export declare namespace MainTally {
  /**
   * `MainTally` on the wire.
   *
   * @see {@link MainTally} for the schema that checks the `runs` and `failed` fields
   * @category models
   */
  export interface Encoded {
    readonly runs: number
    readonly failed: number
  }
}

/**
 * A census of CI runs
 *
 * **Details**
 *
 * What `ci census` found in a window of one workflow's runs: how many it read, the reruns and other events left out, each
 * event's runs, main's pushes, each required name's answer and each job's wait and work. First attempts only. Only
 * `ci.yml` answers a required name.
 *
 * @see {@link Census.Encoded} for fields such as `span` and `runsRead`
 * @category models
 */
export class Census extends S.Opaque<Census, { readonly brand: unique symbol }>()(
  S.Struct({
    workflow: CensusWorkflow.pipe(S.annotateKey({ description: "The workflow whose runs were read" })),
    span: CensusSpan,
    runsRead: count("The completed runs the listing gave"),
    rerunsLeftOut: count("Runs started again (run_attempt above 1), left out"),
    otherEventsLeftOut: count("First attempts of an event the census does not count, left out"),
    events: S.Array(EventTally).pipe(S.annotateKey({ description: "Each event's runs" })),
    main: MainTally,
    answers: S.Array(AnswerTally).pipe(S.annotateKey({ description: "Each event's required names" })),
    jobs: S.Array(JobTally).pipe(S.annotateKey({ description: "Each event's jobs" }))
  }).pipe($I.annotate("Census", { description: "A census of CI runs" }))
) {
  static readonly FromJson = S.fromJsonString(Census).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Census {
  /**
   * `Census` on the wire, as `--json` prints it.
   *
   * @see {@link Census} for the schema that checks fields such as `span` and `runsRead`
   * @category models
   */
  export interface Encoded {
    readonly workflow: CensusWorkflow.Encoded
    readonly span: CensusSpan.Encoded
    readonly runsRead: number
    readonly rerunsLeftOut: number
    readonly otherEventsLeftOut: number
    readonly events: ReadonlyArray<EventTally.Encoded>
    readonly main: MainTally.Encoded
    readonly answers: ReadonlyArray<AnswerTally.Encoded>
    readonly jobs: ReadonlyArray<JobTally.Encoded>
  }
}
