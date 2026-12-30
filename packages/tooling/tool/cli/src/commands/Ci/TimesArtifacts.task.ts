/**
 * The turbo times a run of `ci.yml` keeps: the `turbo-runs-*` artifacts its jobs uploaded (`.turbo/runs/*.json`),
 * downloaded through `gh run download` into a folder that is removed once each summary in it is read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { NO_RECORD_ENDING } from "../Check/CheckSummary.task.ts"

/** What `gh run download` says when the run holds none of the artifacts named: GitHub no longer has them. */
const noneHeld = (said: string): boolean =>
  Str.includes("no valid artifacts")(said) || Str.includes("no artifact matches")(said)

/** What a download of a run's kept times is given. */
interface ArtifactsAsk<Summary> {
  /** The run's id. */
  readonly run: number
  /** The repository, `<owner>/<name>`; the checkout's own when none is named. */
  readonly repository: O.Option<string>
  /** The artifacts to read, by name. */
  readonly artifacts: A.NonEmptyReadonlyArray<string>
  /** Reads the text of one turbo summary. */
  readonly summary: (text: string) => Effect.Effect<Summary, S.SchemaError>
}

/** One artifact that was held, with what each turbo summary in it reads as. */
interface HeldArtifact<Summary> {
  readonly artifact: string
  readonly summaries: ReadonlyArray<Summary>
  /** Whether a check of the job failed and left no summary, so the summaries do not tell all that failed. */
  readonly partial: boolean
}

/** Every turbo summary in a folder and the folders under it, and whether a check that failed left none. */
const summariesIn = Effect.fnUntraced(function* <Summary>(input: {
  readonly dir: string
  readonly summary: ArtifactsAsk<Summary>["summary"]
}): Effect.fn.Return<Omit<HeldArtifact<Summary>, "artifact">, RepoError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const names = yield* fs
    .readDirectory(input.dir, { recursive: true })
    .pipe(Effect.mapError(RepoError.fromPathError(input.dir)))
  const summaries = yield* Effect.forEach(
    A.filter(names, (name) => Str.endsWith(".json")(name) && !Str.endsWith(NO_RECORD_ENDING)(name)),
    (name) => {
      const file = path.join(input.dir, name)
      return fs.readFileString(file).pipe(Effect.flatMap(input.summary), Effect.mapError(RepoError.fromPathError(file)))
    },
    { concurrency: 1 }
  )
  return { summaries, partial: A.some(names, Str.endsWith(NO_RECORD_ENDING)) }
})

/**
 * The turbo summaries in the artifacts named, for each artifact the run still holds. One it does not hold is left out
 * of the answer; a download that failed for any other reason, or a summary that does not read, fails.
 *
 * **Details**
 *
 * One download costs about one call of GitHub's core quota to list the run's artifacts and one for each artifact named.
 * The summaries are read one at a time, so `summary` decides how much of each stays in memory.
 *
 * @category programs
 */
export const timesArtifacts = Effect.fn("Ci.timesArtifacts")(function* <Summary>(
  ask: ArtifactsAsk<Summary>
): Effect.fn.Return<ReadonlyArray<HeldArtifact<Summary>>, RepoError, Repo | FileSystem.FileSystem | Path.Path> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const dir = yield* fs
        .makeTempDirectoryScoped({ prefix: "beep-ci-times-" })
        .pipe(Effect.mapError(RepoError.fromPathError("a temporary folder")))
      const answer = yield* repo.run(
        "gh",
        [
          "run",
          "download",
          `${ask.run}`,
          ...A.flatMap(O.toArray(ask.repository), (repository) => ["--repo", repository]),
          "--dir",
          dir,
          ...A.flatMap(ask.artifacts, (artifact) => ["--name", artifact])
        ],
        { stdin: "" }
      )
      if (answer.code !== 0) {
        if (noneHeld(answer.stderr)) return []
        return yield* RepoError.make({
          path: "gh",
          message: `Downloading the kept turbo times of run ${ask.run} failed (gh exited ${answer.code}): ${Str.trim(answer.stderr)}`
        })
      }
      // One artifact named is unpacked into the folder itself; several, each into a folder of its name.
      const alone = ask.artifacts.length === 1
      const placed = yield* Effect.forEach(
        ask.artifacts,
        (artifact) => {
          const own = path.join(dir, artifact)
          return fs.exists(own).pipe(
            Effect.orElseSucceed(() => false),
            Effect.map((unpacked) => (unpacked ? [{ artifact, at: own }] : alone ? [{ artifact, at: dir }] : []))
          )
        },
        { concurrency: 1 }
      )
      return yield* Effect.forEach(
        A.flatten(placed),
        ({ artifact, at }) =>
          Effect.map(summariesIn({ dir: at, summary: ask.summary }), (held) => ({ artifact, ...held })),
        { concurrency: 1 }
      )
    })
  )
})

/** When a job of an attempt ran: a job the attempt did not run again keeps the times it had in the one before. */
class RanJob extends S.Opaque<RanJob, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The job's name" })),
    started_at: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When it began; null when it never did" }),
      S.OptionFromNullOr
    ),
    completed_at: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When it ended; null when it has not" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("RanJob", { description: "When a job of an attempt ran" }))
) {
  static readonly FromJson = S.fromJsonString(RanJob).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

/** An artifact a run holds, by the name and the moment it was uploaded. */
class HeldName extends S.Opaque<HeldName, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The artifact's name" })),
    created_at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it was uploaded" }))
  }).pipe($I.annotate("HeldName", { description: "An artifact a run holds" }))
) {
  static readonly FromJson = S.fromJsonString(HeldName).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

/**
 * A job of an attempt whose kept times are wanted, by its name and that of its artifact on a run's first attempt.
 *
 * @category models
 */
export interface TimesOfJob {
  readonly job: string
  readonly artifact: string
}

/**
 * The names of the artifacts jobs of one attempt uploaded, by job; a job whose artifact cannot be told is left out.
 *
 * **Details**
 *
 * A later attempt uploads its times under a name of its own, and holds the jobs it did not run again with the times of
 * the attempt they ran in. So past the first attempt each job's artifact is the one uploaded while it ran. That takes two
 * calls of GitHub's core quota.
 *
 * **Gotchas**
 *
 * Runs made before the names told attempts apart hold several artifacts of one name, and a download by name gives any of
 * them. Such a name answers for no job.
 *
 * @category programs
 */
export const timesArtifactNames = Effect.fn("Ci.timesArtifactNames")(function* (asked: {
  readonly run: number
  readonly attempt: number
  readonly repository: O.Option<string>
  readonly jobs: ReadonlyArray<TimesOfJob>
}): Effect.fn.Return<ReadonlyArray<TimesOfJob>, RepoError, Repo> {
  const { run, attempt, repository, jobs } = asked
  if (attempt === 1 || !A.isReadonlyArrayNonEmpty(jobs)) return jobs
  const repo = yield* Repo
  const listed = Effect.fnUntraced(function* <Line>(ask: {
    readonly path: string
    readonly jq: string
    readonly line: (text: string) => Effect.Effect<Line, S.SchemaError>
  }): Effect.fn.Return<ReadonlyArray<Line>, RepoError> {
    const name = O.getOrElse(repository, () => "{owner}/{repo}")
    const path = `repos/${name}/actions/runs/${run}/${ask.path}?per_page=100`
    const answer = yield* repo.run("gh", ["api", path, "--paginate", "--jq", ask.jq], { stdin: "" })
    if (answer.code !== 0)
      return yield* RepoError.make({
        path: "gh",
        message: `Listing ${ask.path} of run ${run} failed (gh exited ${answer.code}): ${Str.trim(answer.stderr)}`
      })
    return yield* Effect.forEach(
      A.filter(Str.split("\n")(answer.stdout), Str.isNonEmpty),
      (text) => ask.line(text).pipe(Effect.mapError(RepoError.fromGhCodecError(`Listing ${ask.path} of run ${run}`))),
      { concurrency: 1 }
    )
  })
  const ran: ReadonlyArray<RanJob> = yield* listed({
    path: `attempts/${attempt}/jobs`,
    jq: ".jobs[] | {name, started_at, completed_at} | tojson",
    line: RanJob.FromJson.decodeEffect
  })
  const held: ReadonlyArray<HeldName> = yield* listed({
    path: "artifacts",
    jq: ".artifacts[] | select(.expired | not) | {name, created_at} | tojson",
    line: HeldName.FromJson.decodeEffect
  })
  /** The artifacts uploaded under a job's names while it ran. */
  const uploadedBy = ({ job, artifact }: TimesOfJob): ReadonlyArray<string> => {
    const named = A.filter(ran, ({ name }) => name === job)
    const spans = A.flatMap(named, ({ started_at, completed_at }) =>
      O.toArray(O.all({ minimum: started_at, maximum: completed_at }))
    )
    const own = A.filter(held, ({ name }) => name === artifact || Str.startsWith(`${artifact}-attempt-`)(name))
    return A.map(
      A.filter(own, ({ created_at }) => A.some(spans, (span) => DateTime.between(created_at, span))),
      ({ name }) => name
    )
  }
  return A.flatMap(jobs, (one) => {
    const names = uploadedBy(one)
    const told = A.filter(names, (name) => A.filter(held, (other) => other.name === name).length === 1)
    return names.length === 1 ? A.map(told, (artifact) => ({ job: one.job, artifact })) : []
  })
})
