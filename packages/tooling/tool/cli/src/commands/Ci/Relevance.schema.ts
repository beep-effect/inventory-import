/**
 * What `ci relevance` reads and finds, as schemas: turbo's kept times as `--summarize` writes them, the facts of each
 * timed task kept for one run, a job's and a task's verdict, each merged pull request's billed minutes with the part
 * spent on work its change could not fail, by event and by cause, the window's totals against the lines, and this
 * host's local check runs with the task time their changes could not fail, which has no line yet.
 *
 * **Details**
 *
 * Minutes here are billed minutes: a job's length rounded up to a whole minute, as `ci census-pulls` counts them, and
 * a task's share of its job's. A share is a fraction of a minute, so a sum of shares is finite and not whole.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { RunKind } from "../Check/CheckRecord.schema.ts"
import { CensusSpan, CiEvent, count } from "./Census.schema.ts"
import { PullChangeClass } from "./CensusPulls.schema.ts"

/** Billed minutes or a share of them: finite and not negative. */
const minutes = (description: string) =>
  S.Finite.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))

/** A point of a run's time: whole milliseconds since 1970, as turbo writes one. */
const instant = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))

/**
 * Irrelevant minutes attributed to one job or task
 *
 * @see {@link NamedMinutes.Encoded} for the `name` and `minutes` fields
 * @category models
 */
export class NamedMinutes extends S.Opaque<NamedMinutes, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The job name or turbo task id" })),
    minutes: minutes("Billed minutes the change could not fail attributed to this job or task")
  }).pipe($I.annotate("NamedMinutes", { description: "Irrelevant minutes attributed to one job or task" }))
) {}

export declare namespace NamedMinutes {
  /**
   * `NamedMinutes` on the wire.
   *
   * @see {@link NamedMinutes} for the schema that checks the `name` and `minutes` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly minutes: number
  }
}

/** Root-level files outside workspaces not listed in alwaysRun, isDocument or rootSettings. */
const unmappedRootFilesField = S.Array(S.String).pipe(
  S.annotateKey({
    description: "Root-level files outside workspaces listed in neither alwaysRun, isDocument nor rootSettings"
  }),
  S.withConstructorDefault(Effect.succeed([]))
)

/** Irrelevant minutes attributed to jobs, ordered largest first. */
const irrelevantJobsField = S.Array(NamedMinutes).pipe(
  S.annotateKey({ description: "Jobs with irrelevant minutes, largest first" }),
  S.withConstructorDefault(Effect.succeed([]))
)

/** Irrelevant minutes attributed to tasks inside reached jobs, ordered largest first. */
const irrelevantTasksField = S.Array(NamedMinutes).pipe(
  S.annotateKey({ description: "Tasks inside reached jobs with irrelevant minutes, largest first" }),
  S.withConstructorDefault(Effect.succeed([]))
)

/**
 * How one task of turbo's kept run ended in time
 *
 * @see {@link TurboTaskSpan.Encoded} for the `startTime` and `endTime` fields
 * @category models
 */
export class TurboTaskSpan extends S.Opaque<TurboTaskSpan, { readonly brand: unique symbol }>()(
  S.Struct({
    startTime: instant("When the task started"),
    endTime: instant("When the task ended")
  }).pipe($I.annotate("TurboTaskSpan", { description: "How one task of turbo's kept run ended in time" }))
) {}

export declare namespace TurboTaskSpan {
  /**
   * `TurboTaskSpan` on the wire.
   *
   * @see {@link TurboTaskSpan} for the schema that checks the `startTime` and `endTime` fields
   * @category models
   */
  export interface Encoded {
    readonly startTime: number
    readonly endTime: number
  }
}

/**
 * Whether turbo replayed a task or ran it
 *
 * @see {@link TurboTaskCache.Encoded} for the `status` field
 * @category models
 */
export class TurboTaskCache extends S.Opaque<TurboTaskCache, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.String.pipe(S.annotateKey({ description: "`HIT` when turbo replayed the task, `MISS` when it ran it" }))
  }).pipe($I.annotate("TurboTaskCache", { description: "Whether turbo replayed a task or ran it" }))
) {}

export declare namespace TurboTaskCache {
  /**
   * `TurboTaskCache` on the wire.
   *
   * @see {@link TurboTaskCache} for the schema that checks the `status` field
   * @category models
   */
  export interface Encoded {
    readonly status: string
  }
}

/**
 * One task of turbo's kept run, with what it hashed
 *
 * **Details**
 *
 * `inputs` are the files turbo hashed for the task, each path relative to the task's `directory`, which is relative to
 * the repository's root and empty for a root task. `dependencies` are the tasks it waits for, by turbo's id.
 *
 * @see {@link TurboTimedTask.Encoded} for fields such as `taskId` and `task`
 * @category models
 */
export class TurboTimedTask extends S.Opaque<TurboTimedTask, { readonly brand: unique symbol }>()(
  S.Struct({
    taskId: S.String.pipe(S.annotateKey({ description: "Turbo's id: `<package>#<task>`, or `//#<task>`" })),
    task: S.String.pipe(S.annotateKey({ description: "The task's name, as its turbo.json keys it" })),
    directory: S.String.pipe(S.annotateKey({ description: "The package's folder from the root; empty for the root" })),
    inputs: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The files turbo hashed, each by its path from the task's folder" }),
      S.withDecodingDefault(Effect.succeed({}))
    ),
    dependencies: S.Array(S.String).pipe(
      S.annotateKey({ description: "The tasks this one waits for, by turbo's id" }),
      S.withDecodingDefault(Effect.succeed([]))
    ),
    cache: TurboTaskCache,
    execution: S.OptionFromOptionalKey(TurboTaskSpan).pipe(
      S.annotateKey({ description: "When it started and ended; none when turbo never started it" })
    )
  }).pipe($I.annotate("TurboTimedTask", { description: "One task of turbo's kept run, with what it hashed" }))
) {}

export declare namespace TurboTimedTask {
  /**
   * `TurboTimedTask` on the wire.
   *
   * @see {@link TurboTimedTask} for the schema that checks fields such as `taskId` and `task`
   * @category models
   */
  export interface Encoded {
    readonly taskId: string
    readonly task: string
    readonly directory: string
    readonly inputs?: { readonly [path: string]: string } | undefined
    readonly dependencies?: ReadonlyArray<string> | undefined
    readonly cache: TurboTaskCache.Encoded
    readonly execution?: TurboTaskSpan.Encoded
  }
}

/**
 * What every task of a turbo run hashed besides its own inputs
 *
 * @see {@link TurboGlobalInputs.Encoded} for the `files` field
 * @category models
 */
export class TurboGlobalInputs extends S.Opaque<TurboGlobalInputs, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The files every task hashed, by their path from the root" }),
      S.withDecodingDefault(Effect.succeed({}))
    )
  }).pipe(
    $I.annotate("TurboGlobalInputs", { description: "What every task of a turbo run hashed besides its own inputs" })
  )
) {}

export declare namespace TurboGlobalInputs {
  /**
   * `TurboGlobalInputs` on the wire.
   *
   * @see {@link TurboGlobalInputs} for the schema that checks the `files` field
   * @category models
   */
  export interface Encoded {
    readonly files?: { readonly [path: string]: string } | undefined
  }
}

/**
 * The command a turbo run was given
 *
 * @see {@link TurboRunCommand.Encoded} for the `command` field
 * @category models
 */
export class TurboRunCommand extends S.Opaque<TurboRunCommand, { readonly brand: unique symbol }>()(
  S.Struct({
    command: S.String.pipe(
      S.annotateKey({ description: "The command as turbo writes it back; `--force` in it forced every task" }),
      S.withDecodingDefault(Effect.succeed(""))
    )
  }).pipe($I.annotate("TurboRunCommand", { description: "The command a turbo run was given" }))
) {}

export declare namespace TurboRunCommand {
  /**
   * `TurboRunCommand` on the wire.
   *
   * @see {@link TurboRunCommand} for the schema that checks the `command` field
   * @category models
   */
  export interface Encoded {
    readonly command?: string | undefined
  }
}

/**
 * Turbo's kept times of one run, as turbo's `--summarize` writes them, one file a run
 *
 * **Details**
 *
 * Only what `ci relevance` reads of the file: the command, the files every task hashed, and each task's inputs,
 * dependencies, cache result and times.
 *
 * @see {@link TurboRunTimes.Encoded} for fields such as `execution` and `globalCacheInputs`
 * @category models
 */
export class TurboRunTimes extends S.Opaque<TurboRunTimes, { readonly brand: unique symbol }>()(
  S.Struct({
    execution: TurboRunCommand,
    globalCacheInputs: TurboGlobalInputs.pipe(
      S.annotateKey({ description: "What every task hashed besides its own inputs" }),
      S.withDecodingDefault(Effect.succeed({}))
    ),
    tasks: S.Array(TurboTimedTask).pipe(S.annotateKey({ description: "Every task of the run" }))
  }).pipe(
    $I.annotate("TurboRunTimes", {
      description: "Turbo's kept times of one run, as turbo's `--summarize` writes them, one file a run"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(TurboRunTimes).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

export declare namespace TurboRunTimes {
  /**
   * `TurboRunTimes` on the wire.
   *
   * @see {@link TurboRunTimes} for the schema that checks fields such as `execution` and `globalCacheInputs`
   * @category models
   */
  export interface Encoded {
    readonly execution: TurboRunCommand.Encoded
    readonly globalCacheInputs?: TurboGlobalInputs.Encoded | undefined
    readonly tasks: ReadonlyArray<TurboTimedTask.Encoded>
  }
}

/**
 * One timed task of a job, with the changed paths among its inputs
 *
 * **Details**
 *
 * What a run's kept times say of one task for the change the run is judged by: its id and name, the changed paths
 * turbo hashed for it (from the root), the tasks it waits for, whether turbo replayed it, whether its turbo run was
 * forced, and when it ran. The paths kept are only those the change holds, so the record stays small. The change is the
 * pull request's, or for a push that brought several merges, that of them all.
 *
 * @see {@link TaskFacts.Encoded} for fields such as `taskId` and `task`
 * @category models
 */
export class TaskFacts extends S.Opaque<TaskFacts, { readonly brand: unique symbol }>()(
  S.Struct({
    taskId: S.String.pipe(S.annotateKey({ description: "Turbo's id: `<package>#<task>`, or `//#<task>`" })),
    task: S.String.pipe(S.annotateKey({ description: "The task's name" })),
    touched: S.Array(S.String).pipe(
      S.annotateKey({ description: "The changed paths among the task's own inputs, from the root" })
    ),
    globalTouched: S.Array(S.String).pipe(
      S.annotateKey({ description: "The changed paths among what every task of its run hashed, from the root" })
    ),
    dependencies: S.Array(S.String).pipe(S.annotateKey({ description: "The tasks it waits for, by turbo's id" })),
    replayed: S.Boolean.pipe(S.annotateKey({ description: "Whether turbo replayed it from a cache" })),
    forced: S.Boolean.pipe(S.annotateKey({ description: "Whether its turbo run was given `--force`" })),
    span: S.OptionFromNullOr(TurboTaskSpan).pipe(
      S.annotateKey({ description: "When it started and ended; null when it never started" })
    )
  }).pipe($I.annotate("TaskFacts", { description: "One timed task of a job, with the changed paths among its inputs" }))
) {}

export declare namespace TaskFacts {
  /**
   * `TaskFacts` on the wire.
   *
   * @see {@link TaskFacts} for the schema that checks fields such as `taskId` and `task`
   * @category models
   */
  export interface Encoded {
    readonly taskId: string
    readonly task: string
    readonly touched: ReadonlyArray<string>
    readonly globalTouched: ReadonlyArray<string>
    readonly dependencies: ReadonlyArray<string>
    readonly replayed: boolean
    readonly forced: boolean
    readonly span: TurboTaskSpan.Encoded | null
  }
}

/**
 * The timed tasks of one job, read from the artifact its times are kept under
 *
 * @see {@link JobTimes.Encoded} for the `artifact` and `tasks` fields
 * @category models
 */
export class JobTimes extends S.Opaque<JobTimes, { readonly brand: unique symbol }>()(
  S.Struct({
    artifact: S.String.pipe(S.annotateKey({ description: "The artifact the job's turbo times are kept under" })),
    tasks: S.Array(TaskFacts).pipe(S.annotateKey({ description: "Every task of every turbo run of the job" }))
  }).pipe(
    $I.annotate("JobTimes", {
      description: "The timed tasks of one job, read from the artifact its times are kept under"
    })
  )
) {}

export declare namespace JobTimes {
  /**
   * `JobTimes` on the wire.
   *
   * @see {@link JobTimes} for the schema that checks the `artifact` and `tasks` fields
   * @category models
   */
  export interface Encoded {
    readonly artifact: string
    readonly tasks: ReadonlyArray<TaskFacts.Encoded>
  }
}

/**
 * The version of the computation that makes a run's kept facts from turbo's times (`taskFactsOf`).
 *
 * **Gotchas**
 *
 * Raise it with any change to what that computation answers for the same times and paths, or to which paths a run is
 * judged by. Facts kept by another version are read again from GitHub; without the change the old answers would be
 * reused for as long as they are kept.
 *
 * @category constants
 */
export const runTimesVersion = 3

/**
 * The kept times read for one run attempt, as the cache keeps them
 *
 * **Details**
 *
 * One entry for each artifact asked for and found; an artifact asked for and not found (expired, or never uploaded)
 * is named in `missing`. `version` says which version of the computation made the facts; a file written before files
 * named one is version 1.
 *
 * @see {@link RunTimes.Encoded} for fields such as `version` and `jobs`
 * @category models
 */
export class RunTimes extends S.Opaque<RunTimes, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The version of the computation that made the facts" }),
      S.withConstructorDefault(Effect.succeed(runTimesVersion)),
      S.withDecodingDefaultTypeKey(Effect.succeed(1))
    ),
    jobs: S.Array(JobTimes).pipe(S.annotateKey({ description: "The jobs whose times were found" })),
    missing: S.Array(S.String).pipe(S.annotateKey({ description: "The artifacts asked for and not found" }))
  }).pipe($I.annotate("RunTimes", { description: "The kept times read for one run attempt, as the cache keeps them" }))
) {
  static readonly FromJson = S.fromJsonString(RunTimes).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace RunTimes {
  /**
   * `RunTimes` on the wire.
   *
   * @see {@link RunTimes} for the schema that checks fields such as `version` and `jobs`
   * @category models
   */
  export interface Encoded {
    readonly version?: number
    readonly jobs: ReadonlyArray<JobTimes.Encoded>
    readonly missing: ReadonlyArray<string>
  }
}

/**
 * What a job of `ci.yml` is to a change
 *
 * **Details**
 *
 * `Planning` is the plan's own job, never irrelevant; `Gate` a required name that waits for the others; `Reached` a
 * job one of whose partitions the plan allocates for the change; `NotReached` one whose partitions it leaves out;
 * `Unmapped` a job whose name the partition table does not hold, counted as reached and named.
 *
 * @see {@link JobVerdict.Encoded} for the input alternatives including `"Planning"` and `"Gate"`
 * @category models
 */
export const JobVerdict = LiteralKit(["Planning", "Gate", "Reached", "NotReached", "Unmapped"]).pipe(
  $I.annotate("JobVerdict", { description: "What a job of `ci.yml` is to a change" })
)

export type JobVerdict = typeof JobVerdict.Type

export declare namespace JobVerdict {
  /**
   * `JobVerdict` on the wire.
   *
   * @see {@link JobVerdict} for the schema that distinguishes the cases including `"Planning"` and `"Gate"`
   * @category models
   */
  export type Encoded = "Planning" | "Gate" | "Reached" | "NotReached" | "Unmapped"
}

/**
 * Why a task the change did not reach still ran
 *
 * **Details**
 *
 * `ForcedRun`: its turbo run was given `--force`. `WiderInputs`: the change reached it only through what every task of
 * the run hashes (turbo's global inputs, or the lockfile), not through its own inputs. `NoCacheResult`: no input of
 * it changed, and still no result was there to replay.
 *
 * @see {@link TaskCause.Encoded} for the input alternatives including `"ForcedRun"` and `"WiderInputs"`
 * @category models
 */
export const TaskCause = LiteralKit(["ForcedRun", "WiderInputs", "NoCacheResult"]).pipe(
  $I.annotate("TaskCause", { description: "Why a task the change did not reach still ran" })
)

export type TaskCause = typeof TaskCause.Type

export declare namespace TaskCause {
  /**
   * `TaskCause` on the wire.
   *
   * @see {@link TaskCause} for the schema that distinguishes the cases including `"ForcedRun"` and `"WiderInputs"`
   * @category models
   */
  export type Encoded = "ForcedRun" | "WiderInputs" | "NoCacheResult"
}

/**
 * What a timed task is to a change
 *
 * **Details**
 *
 * `Reached`: a changed path is among its own inputs, or a task it waits for is reached. `WholeTree`: a law listed by
 * name as reading the whole tree, reached by every change and shown apart. `Replayed`: not reached, and turbo replayed
 * it, which is the cache doing its work. `Irrelevant`: not reached, and run all the same, with the cause.
 *
 * @see {@link TaskVerdict.Encoded} for the cases tagged `Reached` and `WholeTree` among others
 * @see {@link TaskCause} for the reasons a task can run
 * @category models
 */
export const TaskVerdict = S.TaggedUnion({
  Reached: {},
  WholeTree: {},
  Replayed: {},
  Irrelevant: { cause: TaskCause.pipe(S.annotateKey({ description: "Why it ran" })) }
}).pipe($I.annotate("TaskVerdict", { description: "What a timed task is to a change" }))

export type TaskVerdict = typeof TaskVerdict.Type

export declare namespace TaskVerdict {
  /**
   * `TaskVerdict` on the wire.
   *
   * @see {@link TaskVerdict} for the schema that checks the cases tagged `Reached` and `WholeTree` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Reached" }
    | { readonly _tag: "WholeTree" }
    | { readonly _tag: "Replayed" }
    | { readonly _tag: "Irrelevant"; readonly cause: TaskCause.Encoded }
}

/**
 * The billed minutes the change could not fail, by cause
 *
 * **Details**
 *
 * `jobNotReached` is whole jobs the plan leaves out for the change; the other three are tasks inside a reached job.
 *
 * @see {@link Causes.Encoded} for fields such as `jobNotReached` and `forcedRun`
 * @see {@link JobVerdict} for how the reader classifies a job
 * @see {@link TaskCause} for the reasons counted per task
 * @category models
 */
export class Causes extends S.Opaque<Causes, { readonly brand: unique symbol }>()(
  S.Struct({
    jobNotReached: minutes("Minutes in jobs the plan leaves out for the change"),
    forcedRun: minutes("Minutes in tasks not reached that ran because their turbo run was forced"),
    widerInputs: minutes("Minutes in tasks reached only through what every task hashes"),
    noCacheResult: minutes("Minutes in tasks not reached that found no result to replay")
  }).pipe($I.annotate("Causes", { description: "The billed minutes the change could not fail, by cause" }))
) {
  static readonly none = Causes.make({ jobNotReached: 0, forcedRun: 0, widerInputs: 0, noCacheResult: 0 })
}

export declare namespace Causes {
  /**
   * `Causes` on the wire.
   *
   * @see {@link Causes} for the schema that checks fields such as `jobNotReached` and `forcedRun`
   * @category models
   */
  export interface Encoded {
    readonly jobNotReached: number
    readonly forcedRun: number
    readonly widerInputs: number
    readonly noCacheResult: number
  }
}

const irrelevantSetupApartField = minutes(
  "Minutes the change could not fail when a job's setup is waste only if none of its tasks was relevant"
)

const irrelevantBySourcesField = minutes(
  "Minutes the change could not fail when `generated:write` is needed where a source it reads changed and a task that waits for it ran; for information only"
)

/**
 * One event's runs and billed minutes for a pull request, and what of them the change could not fail
 *
 * @see {@link EventRelevance.Encoded} for fields such as `event` and `runs`
 * @category models
 */
export class EventRelevance extends S.Opaque<EventRelevance, { readonly brand: unique symbol }>()(
  S.Struct({
    event: CiEvent.pipe(S.annotateKey({ description: "The event" })),
    runs: count("The runs of the event that belong to the pull request"),
    billedMinutes: minutes("Their jobs' billed minutes, the planning job's among them"),
    cancelledMinutes: minutes("Of those, the minutes inside cancelled runs"),
    planningMinutes: minutes("The planning job's billed minutes, billed and never irrelevant"),
    wholeTree: minutes("Minutes in tasks listed by name as reading the whole tree, counted as reached"),
    causes: Causes,
    irrelevantSetupApart: irrelevantSetupApartField,
    irrelevantBySources: irrelevantBySourcesField
  }).pipe(
    $I.annotate("EventRelevance", {
      description: "One event's runs and billed minutes for a pull request, and what of them the change could not fail"
    })
  )
) {}

export declare namespace EventRelevance {
  /**
   * `EventRelevance` on the wire.
   *
   * @see {@link EventRelevance} for the schema that checks fields such as `event` and `runs`
   * @category models
   */
  export interface Encoded {
    readonly event: CiEvent.Encoded
    readonly runs: number
    readonly billedMinutes: number
    readonly cancelledMinutes: number
    readonly planningMinutes: number
    readonly wholeTree: number
    readonly causes: Causes.Encoded
    readonly irrelevantSetupApart: number
    readonly irrelevantBySources: number
  }
}

/**
 * Another merge a pull request's push brought, whose paths judge the push's run too
 *
 * @see {@link BroughtMerge.Encoded} for the `number` and `pathsWhole` fields
 * @category models
 */
export class BroughtMerge extends S.Opaque<BroughtMerge, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "Its pull request's number" })),
    pathsWhole: S.Boolean.pipe(S.annotateKey({ description: "Whether every path it changed was read" }))
  }).pipe(
    $I.annotate("BroughtMerge", {
      description: "Another merge a pull request's push brought, whose paths judge the push's run too"
    })
  )
) {}

export declare namespace BroughtMerge {
  /**
   * `BroughtMerge` on the wire.
   *
   * @see {@link BroughtMerge} for the schema that checks the `number` and `pathsWhole` fields
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly pathsWhole: boolean
  }
}

/**
 * One merged pull request's billed minutes and the part its change could not fail
 *
 * **Details**
 *
 * `pathsWhole` is false when GitHub gave fewer paths than the pull request changes, and then the plan runs every job,
 * as it does for a change it cannot read. `broughtWith` holds the other merges its push brought: the push's run is
 * counted here alone and judged by the paths of them all, and where those of one were not all read, every job of that
 * run counts as reached. `jobsUnmapped` names the jobs the partition table does not hold, counted as
 * reached; `timesUnread` the reached jobs whose kept times were not found, whose minutes count as reached.
 *
 * @see {@link PullRelevance.Encoded} for fields such as `number` and `changeClass`
 * @category models
 */
export class PullRelevance extends S.Opaque<PullRelevance, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "The pull request's number" })),
    changeClass: PullChangeClass.pipe(S.annotateKey({ description: "What its paths make it" })),
    files: count("The paths read for it"),
    pathsWhole: S.Boolean.pipe(S.annotateKey({ description: "Whether every changed path was read" })),
    broughtWith: S.Array(BroughtMerge).pipe(S.annotateKey({ description: "The other merges its push brought" })),
    events: S.Array(EventRelevance).pipe(S.annotateKey({ description: "Each event's runs and minutes" })),
    jobsUnmapped: S.Array(S.String).pipe(
      S.annotateKey({ description: "Job names the partition table does not hold, counted as reached" })
    ),
    timesUnread: count("Reached jobs whose kept times were not found, counted as reached"),
    unmappedRootFiles: unmappedRootFilesField,
    irrelevantJobs: irrelevantJobsField,
    irrelevantTasks: irrelevantTasksField
  }).pipe(
    $I.annotate("PullRelevance", {
      description: "One merged pull request's billed minutes and the part its change could not fail"
    })
  )
) {}

export declare namespace PullRelevance {
  /**
   * `PullRelevance` on the wire.
   *
   * @see {@link PullRelevance} for the schema that checks fields such as `number` and `changeClass`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly changeClass: PullChangeClass.Encoded
    readonly files: number
    readonly pathsWhole: boolean
    readonly broughtWith: ReadonlyArray<BroughtMerge.Encoded>
    readonly events: ReadonlyArray<EventRelevance.Encoded>
    readonly jobsUnmapped: ReadonlyArray<string>
    readonly timesUnread: number
    readonly unmappedRootFiles: ReadonlyArray<string>
    readonly irrelevantJobs: ReadonlyArray<NamedMinutes.Encoded>
    readonly irrelevantTasks: ReadonlyArray<NamedMinutes.Encoded>
  }
}

/**
 * A window's billed minutes and the share its changes could not fail, against the 10% line
 *
 * @see {@link RelevanceTotals.Encoded} for fields such as `billedMinutes` and `irrelevantMinutes`
 * @category models
 */
export class RelevanceTotals extends S.Opaque<RelevanceTotals, { readonly brand: unique symbol }>()(
  S.Struct({
    billedMinutes: minutes("Every merged pull request's billed minutes, the planning job's among them"),
    irrelevantMinutes: minutes("Of those, the minutes its change could not fail"),
    share: S.OptionFromNullOr(S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 }))).pipe(
      S.annotateKey({ description: "Irrelevant over billed; null when nothing was billed" })
    ),
    cancelledMinutes: minutes("Of the billed minutes, those inside cancelled runs"),
    wholeTree: minutes("Minutes in tasks listed as reading the whole tree, counted as reached"),
    planningMinutes: minutes("The planning job's minutes, billed and never irrelevant"),
    causes: Causes,
    irrelevantSetupApart: irrelevantSetupApartField,
    shareSetupApart: S.OptionFromNullOr(S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 }))).pipe(
      S.annotateKey({ description: "Those over billed; null when nothing was billed" })
    ),
    irrelevantBySources: irrelevantBySourcesField,
    shareBySources: S.OptionFromNullOr(S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 }))).pipe(
      S.annotateKey({ description: "Those over billed; null when nothing was billed" })
    )
  }).pipe(
    $I.annotate("RelevanceTotals", {
      description: "A window's billed minutes and the share its changes could not fail, against the 10% line"
    })
  )
) {}

export declare namespace RelevanceTotals {
  /**
   * `RelevanceTotals` on the wire.
   *
   * @see {@link RelevanceTotals} for the schema that checks fields such as `billedMinutes` and `irrelevantMinutes`
   * @category models
   */
  export interface Encoded {
    readonly billedMinutes: number
    readonly irrelevantMinutes: number
    readonly share: number | null
    readonly cancelledMinutes: number
    readonly wholeTree: number
    readonly planningMinutes: number
    readonly causes: Causes.Encoded
    readonly irrelevantSetupApart: number
    readonly shareSetupApart: number | null
    readonly irrelevantBySources: number
    readonly shareBySources: number | null
  }
}

/**
 * The documents-only changes' billed minutes at the median and p90, against the 5-minute line
 *
 * @see {@link DocumentsCost.Encoded} for fields such as `pulls` and `p50`
 * @category models
 */
export class DocumentsCost extends S.Opaque<DocumentsCost, { readonly brand: unique symbol }>()(
  S.Struct({
    pulls: count("The documents-only pull requests merged in the window"),
    p50: S.OptionFromNullOr(minutes("The median, nearest rank")).pipe(
      S.annotateKey({ description: "The median of their billed minutes, nearest rank; null when none merged" })
    ),
    p90: S.OptionFromNullOr(minutes("The 90th percentile, nearest rank")).pipe(
      S.annotateKey({ description: "The 90th percentile of their billed minutes; null when none merged" })
    )
  }).pipe(
    $I.annotate("DocumentsCost", {
      description: "The documents-only changes' billed minutes at the median and p90, against the 5-minute line"
    })
  )
) {}

export declare namespace DocumentsCost {
  /**
   * `DocumentsCost` on the wire.
   *
   * @see {@link DocumentsCost} for the schema that checks fields such as `pulls` and `p50`
   * @category models
   */
  export interface Encoded {
    readonly pulls: number
    readonly p50: number | null
    readonly p90: number | null
  }
}

/**
 * What a local run's change makes of its paths
 *
 * **Details**
 *
 * `Kept`: the record holds every path the change covered, so its tasks are judged. `NotAllKept`: the record kept the
 * first of them and counted the rest, so a task reached only by a path not kept cannot be told; the run is counted
 * apart. `NotRecorded`: a run of a change (`check:changed`, a push or one of its steps) whose record holds no paths,
 * written before records kept them or ended before it read them; counted apart, never as reached or not. `WholeTree`: a
 * run over the whole tree (`bun run check`, `check laws` and the like) recorded before such runs kept the branch's
 * paths against main; counted apart. A whole-tree run recorded since keeps them and is `Kept` or `NotAllKept`.
 *
 * @see {@link LocalPaths.Encoded} for the input alternatives including `"Kept"` and `"NotAllKept"`
 * @category models
 */
export const LocalPaths = LiteralKit(["Kept", "NotAllKept", "NotRecorded", "WholeTree"]).pipe(
  $I.annotate("LocalPaths", { description: "What a local run's change makes of its paths" })
)

export type LocalPaths = typeof LocalPaths.Type

export declare namespace LocalPaths {
  /**
   * `LocalPaths` on the wire.
   *
   * @see {@link LocalPaths} for the schema that distinguishes the cases including `"Kept"` and `"NotAllKept"`
   * @category models
   */
  export type Encoded = "Kept" | "NotAllKept" | "NotRecorded" | "WholeTree"
}

/**
 * A turbo summary a worktree kept
 *
 * **Details**
 *
 * One file of a worktree's `.turbo/runs`, which turbo writes when a run given `--summarize` ends: the worktree, the
 * file's path and when it was last written. A local run's summaries are those its worktree kept that were written
 * while it ran.
 *
 * @see {@link KeptSummary.Encoded} for fields such as `worktree` and `file`
 * @category models
 */
export class KeptSummary extends S.Opaque<KeptSummary, { readonly brand: unique symbol }>()(
  S.Struct({
    worktree: S.String.pipe(S.annotateKey({ description: "The worktree whose .turbo/runs holds it" })),
    file: S.String.pipe(S.annotateKey({ description: "The summary's path" })),
    written: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When it was last written" }))
  }).pipe($I.annotate("KeptSummary", { description: "A turbo summary a worktree kept" }))
) {}

export declare namespace KeptSummary {
  /**
   * `KeptSummary` on the wire.
   *
   * @see {@link KeptSummary} for the schema that checks fields such as `worktree` and `file`
   * @category models
   */
  export interface Encoded {
    readonly worktree: string
    readonly file: string
    readonly written: number
  }
}

/**
 * One local check run's task time, and what of it the change could not fail
 *
 * **Details**
 *
 * Task time is the minutes the run's turbo tasks ran, the tasks running at one moment sharing it equally, read from the
 * summaries its worktree kept; time outside turbo's tasks is not in it. `wholeTree` and `causes` are judged only when
 * `paths` is `Kept`, and are 0 otherwise; `causes.jobNotReached` is always 0, a local run having no jobs.
 * `timesFound` below `turboRuns` means some summaries were not found, and the task time is a floor. `stopped` counts the
 * turbo runs the run was stopped in; their time is counted from a summary where one was kept.
 *
 * @see {@link LocalRunRelevance.Encoded} for fields such as `id` and `kind`
 * @see {@link Causes} for the minutes attributed to each cause
 * @see {@link LocalPaths} for how much of the changed path list was retained
 * @category models
 */
export class LocalRunRelevance extends S.Opaque<LocalRunRelevance, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The run's id in the check record" })),
    kind: RunKind.pipe(S.annotateKey({ description: "What ran" })),
    worktree: S.String.pipe(S.annotateKey({ description: "The worktree it ran in" })),
    startedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it started" })),
    wallMinutes: minutes("Its time on the clock, from its start to its end"),
    paths: LocalPaths.pipe(S.annotateKey({ description: "What its record makes of the paths its change covered" })),
    pathCount: count("How many paths its change covered, kept or not; 0 when none were recorded"),
    turboRuns: count("The turbo runs its record notes"),
    timesFound: count("The summaries of them found in its worktree"),
    stopped: count("Of its turbo runs, those the run was stopped in before they ended, their counts unknown"),
    taskMinutes: minutes("The minutes its turbo tasks ran, shared among the tasks running at once"),
    wholeTree: minutes("Of those, the minutes in tasks listed as reading the whole tree, counted as reached"),
    causes: Causes
  }).pipe(
    $I.annotate("LocalRunRelevance", {
      description: "One local check run's task time, and what of it the change could not fail"
    })
  )
) {}

export declare namespace LocalRunRelevance {
  /**
   * `LocalRunRelevance` on the wire.
   *
   * @see {@link LocalRunRelevance} for the schema that checks fields such as `id` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly kind: RunKind.Encoded
    readonly worktree: string
    readonly startedAt: string
    readonly wallMinutes: number
    readonly paths: LocalPaths.Encoded
    readonly pathCount: number
    readonly turboRuns: number
    readonly timesFound: number
    readonly stopped: number
    readonly taskMinutes: number
    readonly wholeTree: number
    readonly causes: Causes.Encoded
  }
}

/**
 * Local runs counted apart, not judged
 *
 * @see {@link LocalApart.Encoded} for the `runs` and `taskMinutes` fields
 * @category models
 */
export class LocalApart extends S.Opaque<LocalApart, { readonly brand: unique symbol }>()(
  S.Struct({
    runs: count("The runs"),
    taskMinutes: minutes("Their task time")
  }).pipe($I.annotate("LocalApart", { description: "Local runs counted apart, not judged" }))
) {}

export declare namespace LocalApart {
  /**
   * `LocalApart` on the wire.
   *
   * @see {@link LocalApart} for the schema that checks the `runs` and `taskMinutes` fields
   * @category models
   */
  export interface Encoded {
    readonly runs: number
    readonly taskMinutes: number
  }
}

/**
 * The window's local runs on this host and the task time their changes could not fail, with no line set
 *
 * **Details**
 *
 * The judged runs are those whose record kept every path of their change. `share` is what of their task time the
 * changes could not fail; no line is set for it yet, so it is printed and never judged. The runs whose paths were not
 * all kept, not recorded, or that ran the whole tree are counted apart. A push's record notes the turbo runs of its
 * steps, so a push is counted in `pushes` and its work in its steps' rows. `timesNotFound` counts the runs with a turbo
 * run whose summary was not found (its worktree removed, its summaries cleared, or a push's step run in a clone since
 * removed); `stoppedUntimed` those of them stopped while a turbo run ran, whose record notes it with its counts unknown;
 * `notEnded` the runs in the window with no end line.
 *
 * @see {@link LocalTotals.Encoded} for fields such as `runs` and `judged`
 * @category models
 */
export class LocalTotals extends S.Opaque<LocalTotals, { readonly brand: unique symbol }>()(
  S.Struct({
    runs: count("The finished runs that started in the window"),
    judged: LocalApart.pipe(S.annotateKey({ description: "The runs whose record kept every path of their change" })),
    irrelevantMinutes: minutes("Of the judged task time, the minutes the changes could not fail"),
    share: S.OptionFromNullOr(S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 }))).pipe(
      S.annotateKey({ description: "Irrelevant over the judged task time; null when there was none; no line is set" })
    ),
    wholeTree: minutes("Of the judged task time, the minutes in whole-tree tasks, counted as reached"),
    causes: Causes,
    notAllKept: LocalApart.pipe(S.annotateKey({ description: "Runs whose record cut their paths" })),
    notRecorded: LocalApart.pipe(S.annotateKey({ description: "Runs of a change whose record holds no paths" })),
    wholeTreeRuns: LocalApart.pipe(
      S.annotateKey({ description: "Runs over the whole tree recorded before such runs kept the branch's paths" })
    ),
    pushes: count("Pushes, whose record notes their steps' turbo runs: counted in their steps"),
    timesNotFound: count("Runs with a turbo run whose summary was not found"),
    stoppedUntimed: count(
      "Of those, runs stopped while turbo ran whose summary was not found: their task time is unknown"
    ),
    notEnded: count("Runs that started in the window and wrote no end")
  }).pipe(
    $I.annotate("LocalTotals", {
      description:
        "The window's local runs on this host and the task time their changes could not fail, with no line set"
    })
  )
) {}

export declare namespace LocalTotals {
  /**
   * `LocalTotals` on the wire.
   *
   * @see {@link LocalTotals} for the schema that checks fields such as `runs` and `judged`
   * @category models
   */
  export interface Encoded {
    readonly runs: number
    readonly judged: LocalApart.Encoded
    readonly irrelevantMinutes: number
    readonly share: number | null
    readonly wholeTree: number
    readonly causes: Causes.Encoded
    readonly notAllKept: LocalApart.Encoded
    readonly notRecorded: LocalApart.Encoded
    readonly wholeTreeRuns: LocalApart.Encoded
    readonly pushes: number
    readonly timesNotFound: number
    readonly stoppedUntimed: number
    readonly notEnded: number
  }
}

/**
 * The local check runs of a window, read from this host's check record
 *
 * @see {@link LocalRelevance.Encoded} for fields such as `file` and `runs`
 * @category models
 */
export class LocalRelevance extends S.Opaque<LocalRelevance, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The check record read" })),
    runs: S.Array(LocalRunRelevance).pipe(
      S.annotateKey({ description: "Each finished run of the window that made a turbo run" })
    ),
    totals: LocalTotals
  }).pipe(
    $I.annotate("LocalRelevance", {
      description: "The local check runs of a window, read from this host's check record"
    })
  )
) {}

export declare namespace LocalRelevance {
  /**
   * `LocalRelevance` on the wire.
   *
   * @see {@link LocalRelevance} for the schema that checks fields such as `file` and `runs`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly runs: ReadonlyArray<LocalRunRelevance.Encoded>
    readonly totals: LocalTotals.Encoded
  }
}

/**
 * The local check runs of a window alone, as `ci relevance --local` prints them
 *
 * @see {@link LocalReport.Encoded} for the `span` and `local` fields
 * @category models
 */
export class LocalReport extends S.Opaque<LocalReport, { readonly brand: unique symbol }>()(
  S.Struct({
    span: CensusSpan,
    local: LocalRelevance
  }).pipe(
    $I.annotate("LocalReport", {
      description: "The local check runs of a window alone, as `ci relevance --local` prints them"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(LocalReport).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace LocalReport {
  /**
   * `LocalReport` on the wire, as `--local --json` prints it.
   *
   * @see {@link LocalReport} for the schema that checks the `span` and `local` fields
   * @category models
   */
  export interface Encoded {
    readonly span: CensusSpan.Encoded
    readonly local: LocalRelevance.Encoded
  }
}

/**
 * The relevance of a window's merged pull requests and of this host's local check runs
 *
 * @see {@link RelevanceReport.Encoded} for fields such as `span` and `pulls`
 * @category models
 */
export class RelevanceReport extends S.Opaque<RelevanceReport, { readonly brand: unique symbol }>()(
  S.Struct({
    span: CensusSpan,
    pulls: S.Array(PullRelevance).pipe(S.annotateKey({ description: "Each pull request merged in the window" })),
    totals: RelevanceTotals,
    documents: DocumentsCost,
    local: LocalRelevance,
    unmappedRootFiles: unmappedRootFilesField,
    irrelevantJobs: irrelevantJobsField,
    irrelevantTasks: irrelevantTasksField
  }).pipe(
    $I.annotate("RelevanceReport", {
      description: "The relevance of a window's merged pull requests and of this host's local check runs"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(RelevanceReport).pipe(
    withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace RelevanceReport {
  /**
   * `RelevanceReport` on the wire, as `--json` prints it.
   *
   * @see {@link RelevanceReport} for the schema that checks fields such as `span` and `pulls`
   * @category models
   */
  export interface Encoded {
    readonly span: CensusSpan.Encoded
    readonly pulls: ReadonlyArray<PullRelevance.Encoded>
    readonly totals: RelevanceTotals.Encoded
    readonly documents: DocumentsCost.Encoded
    readonly local: LocalRelevance.Encoded
    readonly unmappedRootFiles: ReadonlyArray<string>
    readonly irrelevantJobs: ReadonlyArray<NamedMinutes.Encoded>
    readonly irrelevantTasks: ReadonlyArray<NamedMinutes.Encoded>
  }
}
