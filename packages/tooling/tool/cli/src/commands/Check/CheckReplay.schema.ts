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
import { ProfileJob } from "./CheckProfile.schema.ts"
import type { CiPlan, Partition, PartitionId } from "./CiPartition.schema.ts"
import { PartitionReach, PartitionWork, bareJobName } from "./CiPartition.schema.ts"
import { partitions, previousPartitionNames } from "./CiPartitions.data.ts"
import { allocates } from "./CiPlan.rules.ts"

/**
 * One partition evaluated by replay, with the earlier check names whose primary settings it carries.
 *
 * @category models
 */
export interface ReplayPartition {
  readonly job: ProfileJob
  readonly partition: PartitionId
  readonly name: string
  readonly previousNames: ReadonlyArray<string>
}

/**
 * One current partition or earlier split job name checked on a commit, paired with every partition its work reaches.
 *
 * @category models
 */
export interface ReplayTarget {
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
        GroupChange: ({ job }) => O.some(job)
      })(partition.reach)

/**
 * Non-law partitions reached by a profile job, derived from the partition table and earlier job names so replay
 * cannot drift from CI's matrix. Laws partitions are excluded from `rest` replay because every non-law change runs them
 * alongside code checks.
 *
 * @category constants
 */
export const replayPartitions: ReadonlyArray<ReplayPartition> = A.flatMap(partitions, (partition) =>
  O.match(profileJobOf(partition), {
    onNone: () => A.empty<ReplayPartition>(),
    onSome: (job) =>
      A.of<ReplayPartition>({
        job,
        partition: partition.id,
        name: partition.name,
        previousNames: A.map(
          A.filter(previousPartitionNames, (previous) => previous.id === partition.id),
          (previous) => previous.name
        )
      })
  })
)

/**
 * Every current partition name and earlier split name replay reads on a commit, derived from `replayPartitions` and
 * `previousPartitionNames`. An earlier name reaches every partition its work moved to.
 *
 * @category constants
 */
export const replayTargets: ReadonlyArray<ReplayTarget> = [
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
 * @see {@link CheckRun.Encoded} for fields such as `name` and `conclusion`
 * @category models
 */
export class CheckRun extends S.Opaque<CheckRun, { readonly brand: unique symbol }>()(
  S.Struct({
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
   * @see {@link CheckRun} for the schema that checks fields such as `name` and `conclusion`
   * @category models
   */
  export interface Encoded {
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
 * The names of the partitions one check ran: one, or several joined by " + " where CI's plan packed them onto one
 * runner.
 */
const namesIn = (run: CheckRun): ReadonlyArray<string> => Str.split(" + ")(bareJobName(run.name))

/**
 * The ways a check ends that say something: it passed, or it failed (a time-out is a failure). A skipped, cancelled or
 * neutral end, or one GitHub adds later, is none of them, so the decode of a page stays open to every word GitHub writes.
 */
// literal-case: GitHub's check run conclusion words
const Ended = LiteralKit(["success", "failure", "timed_out"])
const Red = Ended.pick(["failure", "timed_out"])

/**
 * How one partition or earlier check name ended latest on a commit, among completed runs that contain that name.
 *
 * @category getters
 */
export const lastCheckConclusion = (options: {
  readonly runs: ReadonlyArray<CheckRun>
  readonly name: string
}): O.Option<string> =>
  O.flatMap(
    A.last(
      A.sort(
        A.filter(options.runs, (run) => A.contains(namesIn(run), options.name) && O.isSome(run.completed_at)),
        byEnd
      )
    ),
    (run) => run.conclusion
  )

const isInconclusive = (conclusion: string): boolean => conclusion !== "success" && conclusion !== "skipped"

/**
 * How a job's checks last ended on a commit across every current and earlier check name belonging to the job: a red
 * conclusion (`failure` or `timed_out`) wins first, then any inconclusive ending (such as `cancelled`) so a passing
 * sibling never hides an unfinished or cancelled set, then `"success"`, else the last recorded conclusion.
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
    )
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
    ended: S.Int.pipe(S.annotateKey({ description: "Commits on which the job passed or failed" })),
    red: S.Int.pipe(S.annotateKey({ description: "Of those, how many it failed on" })),
    wouldSkip: S.Int.pipe(S.annotateKey({ description: "Of the ended, how many the profile would skip" })),
    skippedRed: S.Array(S.String).pipe(
      S.annotateKey({ description: "Each commit the profile would skip on which the job was red, as #pull@commit" })
    ),
    skippedFlake: S.Array(S.String).pipe(
      S.annotateKey({
        description:
          "Each commit the profile would skip on which the job was red and passed on a later commit with no change reaching it"
      }),
      S.withConstructorDefault(Effect.succeed([]))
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
  }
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
    O.match(lastCheckConclusion({ runs: input.runs, name: target.name }), {
      onNone: () => A.empty<ReplayRow>(),
      onSome: (conclusion) =>
        A.of(
          ReplayRow.make({
            pull: input.pull,
            commit: input.commit,
            job: target.job,
            check: O.some(target.name),
            skips: !A.some(target.ids, (id) => allocates({ plan: input.plan, partition: id })),
            conclusion: O.some(conclusion)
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
      )
    })
  })

/**
 * A line as the command prints it.
 *
 * @category formatting
 */
export const replaySentence = (line: ReplayLine): string => {
  const base = `${line.job}: ${line.ended} runs, ${line.red} red; ${line.wouldSkip} would be skipped, ${line.skippedRed.length} of them red${
    A.isReadonlyArrayNonEmpty(line.skippedRed) ? ` (${A.join(line.skippedRed, ", ")})` : ""
  }`
  return A.isReadonlyArrayNonEmpty(line.skippedFlake)
    ? `${base}; ${line.skippedFlake.length} flake${line.skippedFlake.length === 1 ? "" : "s"} cleared by a later pass (${A.join(line.skippedFlake, ", ")})`
    : base
}
