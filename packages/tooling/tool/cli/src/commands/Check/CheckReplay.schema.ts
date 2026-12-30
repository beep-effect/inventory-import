/**
 * Replays job selection over commits from merged pull requests. For each job it counts the runs that would
 * have been skipped and flags any past failure the selection would have missed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import type { ProfilePackage } from "./CheckProfile.schema.ts"
import { ProfileJob } from "./CheckProfile.schema.ts"
import type { Allocation, CiPlan, Partition, PartitionId } from "./CiPartition.schema.ts"
import { PartitionReach, PartitionWork, checksInJob } from "./CiPartition.schema.ts"
import { partitions, previousPartitionNames } from "./CiPartitions.data.ts"
import { allocates, partitionOf, partitionTasks, partitionWorkspaces, selectionOf } from "./CiPlan.rules.ts"
import type { TaskSpec } from "./TaskInputs.schema.ts"
import { waitedFor } from "./TaskInputs.schema.ts"

interface ReplayTarget {
  readonly job: ProfileJob
  readonly ids: A.NonEmptyReadonlyArray<PartitionId>
  readonly name: string
}

const profileJobOf = (partition: Partition): O.Option<ProfileJob> =>
  PartitionWork.guards.Laws(partition.work)
    ? O.none()
    : PartitionReach.match({
        Every: () => O.none<ProfileJob>(),
        Profiled: ({ job }) => O.some(job),
        PullRequests: ({ job }) => O.some(job),
        Night: () => O.none<ProfileJob>()
      })(partition.reach)

/**
 * Non-law partitions reached by a profile job, derived from the partition table so replay cannot drift from CI's
 * matrix. Laws partitions are excluded from `rest` replay because every non-law change runs them alongside code checks.
 *
 * @category constants
 */
export const replayPartitions: ReadonlyArray<{
  readonly job: ProfileJob
  readonly partition: PartitionId
  readonly name: string
}> = A.getSomes(
  A.map(partitions, (partition) =>
    O.map(profileJobOf(partition), (job) => ({
      job,
      partition: partition.id,
      name: partition.name
    }))
  )
)

/**
 * Every current partition name and earlier split name replay reads on a commit, derived from `replayPartitions` and
 * `previousPartitionNames`. An earlier name reaches every partition its work moved to.
 */
const replayTargets: ReadonlyArray<ReplayTarget> = [
  ...A.map(replayPartitions, (entry): ReplayTarget => ({
    job: entry.job,
    ids: [entry.partition],
    name: entry.name
  })),
  ...A.flatMap(previousPartitionNames, (previous) =>
    O.match(
      A.findFirst(replayPartitions, (entry) => entry.partition === previous.id),
      {
        onNone: () => A.empty<ReplayTarget>(),
        onSome: (primary) =>
          A.of<ReplayTarget>({
            job: primary.job,
            ids: previous.ids,
            name: previous.name
          })
      }
    )
  )
]

const namesFor = (job: ProfileJob): A.NonEmptyReadonlyArray<string> => {
  const found = A.map(
    A.filter(replayPartitions, (entry) => entry.job === job),
    (entry) => entry.name
  )
  return A.isReadonlyArrayNonEmpty(found) ? found : [job]
}

/**
 * The current partition check names belonging to each profile job, derived from `replayPartitions`.
 *
 * @category constants
 */
export const jobCheckNames: R.ReadonlyRecord<ProfileJob, A.NonEmptyReadonlyArray<string>> = {
  rest: namesFor("rest"),
  web: namesFor("web"),
  slow: namesFor("slow"),
  prove: namesFor("prove"),
  verify: namesFor("verify"),
  fold: namesFor("fold"),
  reason: namesFor("reason"),
  "two-reviewers": namesFor("two-reviewers"),
  preview: namesFor("preview"),
  fallow: namesFor("fallow")
}

/**
 * A check on a commit and how it ended
 *
 * **Details**
 *
 * One check GitHub recorded on a commit.
 *
 * @see {@link CheckRun.Encoded} for fields such as `id` and `name`
 * @category models
 */
export class CheckRun extends S.Opaque<CheckRun, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(S.annotateKey({ description: "The job's id, which names its log" })),
    name: S.String.pipe(S.annotateKey({ description: "The job's name" })),
    conclusion: S.String.pipe(
      S.annotateKey({ description: "How it ended: success, failure, skipped, cancelled; none while it runs" }),
      S.OptionFromNullOr
    ),
    completed_at: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When it ended, from the time GitHub writes; none while it runs" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("CheckRun", { description: "A check on a commit and how it ended" }))
) {}

export declare namespace CheckRun {
  /**
   * The encoded value of `CheckRun`, written out.
   *
   * @see {@link CheckRun} for the schema that checks fields such as `id` and `name`
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly name: string
    readonly conclusion: string | null
    readonly completed_at: string | null
  }
}

/**
 * A page of a commit's checks
 *
 * **Details**
 *
 * One page of a commit's checks, as GitHub's API gives it.
 *
 * @see {@link CheckRunsPage.Encoded} for the `total_count` and `check_runs` fields
 * @category models
 */
export class CheckRunsPage extends S.Opaque<CheckRunsPage, { readonly brand: unique symbol }>()(
  S.Struct({
    total_count: S.Int.pipe(S.annotateKey({ description: "How many checks the commit has, over every page" })),
    check_runs: S.Array(CheckRun).pipe(S.annotateKey({ description: "The checks of this page" }))
  }).pipe($I.annotate("CheckRunsPage", { description: "A page of a commit's checks" }))
) {
  static readonly FromJson = S.fromJsonString(CheckRunsPage).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace CheckRunsPage {
  /**
   * The encoded value of `CheckRunsPage`, written out.
   *
   * @see {@link CheckRunsPage} for the schema that checks the `total_count` and `check_runs` fields
   * @category models
   */
  export interface Encoded {
    readonly total_count: number
    readonly check_runs: ReadonlyArray<CheckRun.Encoded>
  }
}

const byEnd = Order.mapInput(O.makeOrder(DateTime.Order), (run: CheckRun) => run.completed_at)

/**
 * The ways a check ends that say something: it passed, or it failed (a time-out is a failure). A skipped, cancelled or
 * neutral end, or one GitHub adds later, is none of them, so the decode of a page stays open to every word GitHub writes.
 */
// literal-case: GitHub's check run conclusion words
const Ended = LiteralKit(["success", "failure", "timed_out"])
const Red = Ended.pick(["failure", "timed_out"])

/** The run of one partition or earlier check name that ended latest on a commit. */
const lastCheck = (options: { readonly runs: ReadonlyArray<CheckRun>; readonly name: string }): O.Option<CheckRun> =>
  A.last(
    A.sort(
      A.filter(options.runs, (run) => A.contains(checksInJob(run.name), options.name) && O.isSome(run.completed_at)),
      byEnd
    )
  )

/**
 * How one partition or earlier check name ended latest on a commit, among completed runs that contain that name.
 */
const lastCheckConclusion = (options: {
  readonly runs: ReadonlyArray<CheckRun>
  readonly name: string
}): O.Option<string> => O.flatMap(lastCheck(options), (run) => run.conclusion)

const isInconclusive = (conclusion: string): boolean => conclusion !== "success" && conclusion !== "skipped"

/**
 * How a job's checks last ended on a commit across every current and earlier check name belonging to the job: a red
 * conclusion (`failure` or `timed_out`) wins first, then any inconclusive ending (such as `cancelled`) so a passing
 * sibling never hides a cancelled set, then `"success"`, else the last recorded conclusion. A run that has not ended
 * is not read.
 *
 * @category getters
 */
export const lastConclusion = (options: {
  readonly runs: ReadonlyArray<CheckRun>
  readonly job: ProfileJob
}): O.Option<string> => {
  const latest = A.getSomes(
    A.map(
      A.filter(replayTargets, (target) => target.job === options.job),
      (target) => lastCheckConclusion({ runs: options.runs, name: target.name })
    )
  )
  return O.orElse(A.findFirst(latest, Red.is), () =>
    O.orElse(A.findFirst(latest, isInconclusive), () =>
      O.orElse(A.findFirst(latest, Ended.is.success), () => A.last(latest))
    )
  )
}

/**
 * What is known of the tasks that failed in a red check the plan would run a part of
 *
 * **Details**
 *
 * `NotAsked`: the check was not red, or the plan runs all of its partitions whole or none. `Unread`: its log is gone, or names no task of
 * turbo's, as when a step beside turbo failed; a person looks at it. `Read` holds the failed tasks that nothing the plan
 * runs holds: none when it would have run each.
 *
 * @see {@link FailedTasks.Encoded} for the input alternatives including `NotAsked.Encoded` and `Unread.Encoded`
 * @category models
 */
export const FailedTasks = S.TaggedUnion({
  NotAsked: {},
  Unread: {},
  Read: {
    leftOut: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Each failed task the plan leaves out, as workspace#task" })
    )
  }
}).pipe(
  $I.annotate("FailedTasks", {
    description: "What is known of the tasks that failed in a red check the plan would run a part of"
  })
)

export type FailedTasks = typeof FailedTasks.Type

export declare namespace FailedTasks {
  /**
   * Narrows `FailedTasks` to records whose `_tag` is `"NotAsked"`.
   *
   * @category models
   */
  export type NotAsked = Extract<FailedTasks, { readonly _tag: "NotAsked" }>
  /**
   * The wire representation of the `NotAsked` case of `FailedTasks` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotAsked {
    /**
     * The `NotAsked` case of `FailedTasks` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAsked"
    }
  }
  /**
   * Narrows `FailedTasks` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<FailedTasks, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `FailedTasks` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `FailedTasks` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
    }
  }
  /**
   * Narrows `FailedTasks` to records whose `_tag` is `"Read"`. Read the decoded payload from `leftOut`.
   *
   * @category models
   */
  export type Read = Extract<FailedTasks, { readonly _tag: "Read" }>
  /**
   * The wire representation of the `Read` case of `FailedTasks` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Read {
    /**
     * The `Read` case of `FailedTasks` in its serialized form, with `leftOut`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Read"
      readonly leftOut: ReadonlyArray<string>
    }
  }
  /**
   * The encoded form accepted by the `FailedTasks` schema.
   *
   * @see {@link FailedTasks} for the schema that distinguishes the cases including `NotAsked.Encoded` and `Unread.Encoded`
   * @category models
   */
  export type Encoded = NotAsked.Encoded | Unread.Encoded | Read.Encoded
}

/**
 * The turbo tasks an allocation runs, by turbo's id: its partition's own, less those the plan left out, and every task
 * those wait for, which turbo runs first and whose failure is the job's.
 */
const runBy = (input: {
  readonly entry: Allocation
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly specs: ReadonlyArray<TaskSpec>
}): ReadonlyArray<string> =>
  O.match(partitionOf({ table: partitions, partition: input.entry.partition }), {
    onNone: () => A.empty<string>(),
    onSome: (partition) => {
      const { tasks, workspaces } = input.entry
      const names = O.getOrElse(workspaces, () =>
        A.map(
          A.flatMap(O.toArray(selectionOf(partition)), (selection) =>
            partitionWorkspaces({ packages: input.packages, selection })
          ),
          (pkg) => pkg.name
        )
      )
      const kept = O.getOrElse(tasks, () => partitionTasks(partition))
      const { packages, specs } = input
      return A.flatMap(names, (workspace) =>
        A.flatMap(kept, (task) => A.fromIterable(waitedFor({ workspace, task, packages, specs })))
      )
    }
  })

/** A line of a job's log on which turbo names the tasks that failed, and none a task printed under its own name. */
const failedLine = /^\S+\s[^@:]*Failed:\s/u

/** A task of a workspace as turbo writes it. */
const taskId = /@[\w.-]+\/[\w.-]+#[\w:-]+/gu

/**
 * What a job's log says of the tasks that failed, against all that a plan runs.
 *
 * **Details**
 *
 * A log is a whole job's, and a job may have held several checks, or a check whose work has moved to other partitions
 * since. So a failed task is left out only when no partition the plan allocates would run it.
 *
 * @category getters
 */
export const failedTasksOf = (input: {
  readonly log: string
  readonly plan: CiPlan
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly specs: ReadonlyArray<TaskSpec>
}): FailedTasks => {
  const failed = A.dedupe(
    A.flatMap(
      A.filter(Str.split("\n")(input.log), (line) => failedLine.test(line)),
      (line: string) => O.getOrElse(Str.match(taskId)(line), () => A.empty<string>())
    )
  )
  if (!A.isReadonlyArrayNonEmpty(failed)) return FailedTasks.cases.Unread.make({})
  const runs = A.flatMap(input.plan.allocated, (entry) =>
    runBy({ entry, packages: input.packages, specs: input.specs })
  )
  return FailedTasks.cases.Read.make({ leftOut: A.difference(failed, runs) })
}

/**
 * A job's past result beside today's profile
 *
 * **Details**
 *
 * One job on one commit of a merged pull request: what the profile says today, and how the job ended then.
 *
 * @see {@link ReplayRow.Encoded} for fields such as `pull` and `commit`
 * @category models
 */
export class ReplayRow extends S.Opaque<ReplayRow, { readonly brand: unique symbol }>()(
  S.Struct({
    pull: S.Int.pipe(S.annotateKey({ description: "The pull request's number" })),
    commit: S.NonEmptyString.pipe(S.annotateKey({ description: "The commit of the pull request the job ran on" })),
    job: ProfileJob.pipe(S.annotateKey({ description: "The job" })),
    check: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The partition or earlier check name this row evaluated" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    skips: S.Boolean.pipe(
      S.annotateKey({ description: "True when the profile would skip the job's work, or rest's package tasks" })
    ),
    conclusion: S.String.pipe(
      S.annotateKey({ description: "How the job last ended on that commit; none when it never ran there" }),
      S.OptionFromNullOr
    ),
    resolvedBy: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "A later commit of the same pull request on which the job passed with no change reaching it"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    narrowedJob: S.Int.pipe(
      S.annotateKey({
        description: "The job's id, when the plan keeps the check for some of its tasks or workspaces alone"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    failed: FailedTasks.pipe(S.withConstructorDefault(Effect.succeed(FailedTasks.cases.NotAsked.make({}))))
  }).pipe($I.annotate("ReplayRow", { description: "A job's past result beside today's profile" }))
) {}

export declare namespace ReplayRow {
  /**
   * The encoded value of `ReplayRow`, written out.
   *
   * @see {@link ReplayRow} for the schema that checks fields such as `pull` and `commit`
   * @category models
   */
  export interface Encoded {
    readonly pull: number
    readonly commit: string
    readonly job: ProfileJob.Encoded
    readonly check?: string
    readonly skips: boolean
    readonly conclusion: string | null
    readonly resolvedBy?: string
    readonly narrowedJob?: number
    readonly failed: FailedTasks.Encoded
  }
}

/**
 * How many runs of a job would be skipped, and the misses
 *
 * **Details**
 *
 * One job's line of the replay.
 *
 * @see {@link ReplayLine.Encoded} for fields such as `job` and `ended`
 * @category models
 */
export class ReplayLine extends S.Opaque<ReplayLine, { readonly brand: unique symbol }>()(
  S.Struct({
    job: ProfileJob.pipe(S.annotateKey({ description: "The job" })),
    ended: S.Int.pipe(
      S.annotateKey({
        description: "Checks of the job that passed or failed, one for each partition or earlier name on a commit"
      })
    ),
    red: S.Int.pipe(S.annotateKey({ description: "Of those, how many failed" })),
    wouldSkip: S.Int.pipe(S.annotateKey({ description: "Of the ended, how many the profile would skip" })),
    skippedRed: S.Array(S.String).pipe(
      S.annotateKey({
        description: "The commit of each red check the profile would skip, as #pull@commit, once for each check"
      })
    ),
    skippedFlake: S.Array(S.String).pipe(
      S.annotateKey({
        description:
          "The commit of each red check the profile would skip that passed on a later commit with no change reaching it, as #pull@commit, once for each check"
      }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    partRed: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Each red check the profile runs a part of and whose failed task it leaves out, with that task"
      }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    partUnread: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Each red check the profile runs a part of and whose failed task no log names, for a look"
      }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    partHeld: S.Int.pipe(
      S.annotateKey({ description: "How many red checks the profile runs a part of, with every failed task in it" }),
      S.withConstructorDefault(Effect.succeed(0))
    )
  }).pipe($I.annotate("ReplayLine", { description: "How many runs of a job would be skipped, and the misses" }))
) {}

export declare namespace ReplayLine {
  /**
   * The encoded value of `ReplayLine`, written out.
   *
   * @see {@link ReplayLine} for the schema that checks fields such as `job` and `ended`
   * @category models
   */
  export interface Encoded {
    readonly job: ProfileJob.Encoded
    readonly ended: number
    readonly red: number
    readonly wouldSkip: number
    readonly skippedRed: ReadonlyArray<string>
    readonly skippedFlake: ReadonlyArray<string>
    readonly partRed: ReadonlyArray<string>
    readonly partUnread: ReadonlyArray<string>
    readonly partHeld: number
  }
}

/** The run of a check name that ended latest on a commit, when it ended with a conclusion. */
const ended = (options: { readonly runs: ReadonlyArray<CheckRun>; readonly name: string }) =>
  O.flatMap(lastCheck(options), ({ id, conclusion }) => O.map(conclusion, (said) => ({ id, conclusion: said })))

/** Whether a plan runs some of what the partitions hold and not all: it leaves one out, or runs a part of one. */
const keepsAPart = (input: { readonly plan: CiPlan; readonly ids: ReadonlyArray<PartitionId> }): boolean => {
  const kept = A.filter(input.plan.allocated, (entry) => A.contains(input.ids, entry.partition))
  const whole = A.filter(kept, ({ tasks, workspaces }) => O.isNone(tasks) && O.isNone(workspaces))
  return A.isReadonlyArrayNonEmpty(kept) && whole.length < input.ids.length
}

/**
 * Builds one replay row for each current partition or earlier split name that completed on a commit. A row skips only
 * when the plan allocates none of the partitions that target's work reaches.
 *
 * @category constructors
 */
export const commitReplayRows = (input: {
  readonly pull: number
  readonly commit: string
  readonly plan: CiPlan
  readonly runs: ReadonlyArray<CheckRun>
}): ReadonlyArray<ReplayRow> =>
  A.flatMap(replayTargets, (target) =>
    O.match(ended({ runs: input.runs, name: target.name }), {
      onNone: () => A.empty<ReplayRow>(),
      onSome: ({ id, conclusion }) =>
        A.of(
          ReplayRow.make({
            pull: input.pull,
            commit: input.commit,
            job: target.job,
            check: O.some(target.name),
            skips: !A.some(target.ids, (id) => allocates({ plan: input.plan, partition: id })),
            conclusion: O.some(conclusion),
            narrowedJob: Red.is(conclusion) && keepsAPart({ plan: input.plan, ids: target.ids }) ? O.some(id) : O.none()
          })
        )
    })
  )

/**
 * The partition ids whose allocation determines whether a replay row would run.
 *
 * @category getters
 */
export const rowTargetIds = (row: ReplayRow): ReadonlyArray<PartitionId> =>
  O.match(row.check, {
    onNone: () =>
      A.map(
        A.filter(replayPartitions, (entry) => entry.job === row.job),
        (entry) => entry.partition
      ),
    onSome: (name) =>
      O.match(
        A.findFirst(replayTargets, (target) => target.name === name),
        {
          onNone: () => A.empty<PartitionId>(),
          onSome: (target) => target.ids
        }
      )
  })

/**
 * Whether a later commit's check run passed the same partition or earlier check name that a row tracks.
 *
 * @category predicates
 */
export const passesSameTarget = (input: { readonly row: ReplayRow; readonly runs: ReadonlyArray<CheckRun> }): boolean =>
  O.match(input.row.check, {
    onNone: () => O.contains(lastConclusion({ runs: input.runs, job: input.row.job }), "success"),
    onSome: (name) => O.contains(lastCheckConclusion({ runs: input.runs, name }), "success")
  })

/**
 * Whether a replay row's last recorded check conclusion failed or timed out.
 *
 * @category predicates
 */
export const isRedRow = (row: ReplayRow): boolean => O.exists(row.conclusion, Red.is)
const isGreen = (row: ReplayRow): boolean => O.exists(row.conclusion, Ended.is.success)

/**
 * One line for each job: only a run that passed or failed counts; a skipped or cancelled one says nothing.
 *
 * @category constructors
 */
export const replayLines = (rows: ReadonlyArray<ReplayRow>): ReadonlyArray<ReplayLine> =>
  A.map(ProfileJob.literals, (job) => {
    const ended = A.filter(rows, (row) => row.job === job && (isRedRow(row) || isGreen(row)))
    const skipped = A.filter(ended, (row) => row.skips)
    const parts = A.flatMap(ended, (row) =>
      FailedTasks.guards.Read(row.failed) ? [{ row, leftOut: row.failed.leftOut }] : []
    )
    const refOf = (row: ReplayRow) => `#${row.pull}@${Str.slice(0, 8)(row.commit)}`
    return ReplayLine.make({
      job,
      ended: ended.length,
      red: A.filter(ended, isRedRow).length,
      wouldSkip: skipped.length,
      skippedRed: A.map(
        A.filter(skipped, (row) => isRedRow(row) && O.isNone(row.resolvedBy)),
        refOf
      ),
      skippedFlake: A.map(
        A.filter(skipped, (row) => isRedRow(row) && O.isSome(row.resolvedBy)),
        refOf
      ),
      partRed: A.flatMap(parts, ({ row, leftOut }) => A.map(leftOut, (task) => `${refOf(row)} ${task}`)),
      partUnread: A.map(
        A.filter(ended, (row) => FailedTasks.guards.Unread(row.failed)),
        refOf
      ),
      partHeld: A.filter(parts, ({ leftOut }) => !A.isReadonlyArrayNonEmpty(leftOut)).length
    })
  })

/** A count of a line's commits in words, with the commits: nothing when there is none. */
const counted =
  (words: string) =>
  (commits: ReadonlyArray<string>): string =>
    A.isReadonlyArrayNonEmpty(commits) ? `; ${commits.length} ${words} (${A.join(A.dedupe(commits), ", ")})` : ""

/**
 * A line as the command prints it: the counts are of checks, and each commit is named once.
 *
 * @category formatting
 */
export const replaySentence = (line: ReplayLine): string => {
  const base = `${line.job}: ${line.ended} runs, ${line.red} red; ${line.wouldSkip} would be skipped, ${line.skippedRed.length} of them red${
    A.isReadonlyArrayNonEmpty(line.skippedRed) ? ` (${A.join(A.dedupe(line.skippedRed), ", ")})` : ""
  }`
  const held = line.partHeld === 0 ? "" : `; ${line.partHeld} red would run in part, with every task that failed`
  return `${base}${counted(line.skippedFlake.length === 1 ? "flake cleared by a later pass" : "flakes cleared by a later pass")(line.skippedFlake)}${held}${counted("failed tasks left out of the part that would run")(line.partRed)}${counted("red would run in part, their failed task not read")(line.partUnread)}`
}
