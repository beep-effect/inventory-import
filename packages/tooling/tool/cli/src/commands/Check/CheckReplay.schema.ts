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
import { bareJobName } from "./CiPartition.schema.ts"

/**
 * The names each job's checks carry on a commit, as its workflow names them: for CI's check, the names its partitions
 * have in the partition table (`CiPartitions.data.ts`), which the plan job gives the runners.
 *
 * @category constants
 */
export const jobCheckNames: R.ReadonlyRecord<ProfileJob, A.NonEmptyReadonlyArray<string>> = {
  rest: [
    "Check, test and build (other workspaces)",
    "Check, test and build of the CLI",
    "Check, test and build of the catalog's domain",
    "Check, test and build of the app",
    "Check, test and build of the app's companions and github-actions"
  ],
  web: ["Check and test the catalog's screens"],
  slow: [
    "Slow tests (app-map and small packages)",
    "Slow tests (CLI and access host)",
    "The app-map attack slow tests",
    "The app's slow tests, the first set",
    "The app's slow tests, the second set",
    "The app's slow tests, the third set"
  ],
  prove: ["The model's proofs"],
  verify: ["The search of the model"],
  // Named "The model against the review region, and a sample of its mutants" while the sample shared its runner; the
  // sample's own job asks this profile too. A replay over runs from before the split finds no fold job.
  fold: [
    "The model against the review region",
    "The model against the review region, the second set",
    "A sample of the models' mutants",
    "A sample of the catalog model's mutants"
  ],
  reason: ["The reasoner on the vocabulary"],
  "two-reviewers": [
    "Two reviewers on one draft",
    "Import series and API reference",
    "Browser accounts, handoff and data grid"
  ],
  preview: ["Preview"],
  fallow: ["Fallow audit"]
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
 * How a job's check last ended on a commit: for each check name belonging to the job, the run of that name (or a
 * packed run that names it among its partitions) that ended latest; if any such latest run failed or timed out, that
 * conclusion wins so a passing set never hides a failing one; else `"success"` if any passed; else the last recorded
 * conclusion, or none when none ran.
 *
 * @category getters
 */
export const lastConclusion = (options: {
  readonly runs: ReadonlyArray<CheckRun>
  readonly job: ProfileJob
}): O.Option<string> => {
  const latest = A.getSomes(
    A.map(jobCheckNames[options.job], (name) =>
      O.flatMap(
        A.last(
          A.sort(
            A.filter(options.runs, (run) => A.contains(namesIn(run), name) && O.isSome(run.completed_at)),
            byEnd
          )
        ),
        (run) => run.conclusion
      )
    )
  )
  return O.orElse(A.findFirst(latest, Red.is), () =>
    O.orElse(A.findFirst(latest, Ended.is.success), () => A.last(latest))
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
 * The ways a check ends that say something: it passed, or it failed (a time-out is a failure). A skipped, cancelled or
 * neutral end, or one GitHub adds later, is none of them, so the decode of a page stays open to every word GitHub writes.
 */
// literal-case: GitHub's check run conclusion words
const Ended = LiteralKit(["success", "failure", "timed_out"])
const Red = Ended.pick(["failure", "timed_out"])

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
