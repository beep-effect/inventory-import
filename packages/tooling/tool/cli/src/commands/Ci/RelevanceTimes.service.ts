/**
 * The kept turbo times of a run of `ci.yml`, as `ci relevance` reads them: the `turbo-runs-*` artifacts its jobs
 * uploaded (`.turbo/runs/*.json`), downloaded through `gh run download`, read into each task's facts for the change,
 * and kept on disk, so a second report over the same runs makes no call for them. It also lists the summaries a local
 * worktree's `.turbo/runs` holds and reads one into its tasks' facts, which is kept nowhere. A test stands in for it,
 * so no test reaches GitHub.
 *
 * **Details**
 *
 * One download costs about one call of GitHub's core quota to list the run's artifacts and one for each artifact
 * named. The facts are kept under the cache home, `XDG_CACHE_HOME` when it names a folder, `$HOME/.cache` when not, at
 * `beep/ci-relevance/<owner>/<name>/<run id>-<attempt>.json`. A run whose artifacts GitHub no longer holds is kept as
 * missing, so it is not asked again; a download that failed for any other reason is not kept. Facts kept by an earlier
 * version of the computation (`runTimesVersion`) are not given, and the next read writes over them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import type { AttemptRef } from "./CensusCache.service.ts"
import { attemptStoreOf } from "./CensusCache.service.ts"
import { taskFactsOf } from "./Relevance.rules.ts"
import type { TaskFacts } from "./Relevance.schema.ts"
import { JobTimes, KeptSummary, RunTimes, TurboRunTimes, runTimesVersion } from "./Relevance.schema.ts"

/** What a read of a run's kept times is given. */
interface TimesAsk {
  /** The run attempt. */
  readonly attempt: AttemptRef
  /** The artifacts to read, one for each reached job that keeps times. */
  readonly artifacts: ReadonlyArray<string>
  /** The paths the run is judged by, from the root: its pull request's, or those of every merge its push brought. */
  readonly changed: ReadonlyArray<string>
}

/** What a read of a local summary is given. */
interface LocalAsk {
  /** The summary's path. */
  readonly file: string
  /** The paths the run's change covered, from the root. */
  readonly changed: ReadonlyArray<string>
}

/**
 * The kept turbo times of a run.
 *
 * @category services
 */
export interface RelevanceTimesShape {
  /** The facts kept for a run attempt; none when none are kept, an earlier version's are, or the file cannot be read. */
  readonly kept: (attempt: AttemptRef) => Effect.Effect<O.Option<RunTimes>>
  /** The facts of the artifacts asked for, downloaded from GitHub and kept. */
  readonly read: (ask: TimesAsk) => Effect.Effect<RunTimes, RepoError>
  /** The turbo summaries a worktree's `.turbo/runs` holds, each with when it was written; none when it holds none. */
  readonly summaries: (worktree: string) => Effect.Effect<ReadonlyArray<KeptSummary>>
  /** The facts of one local summary's tasks for the paths given; none when it cannot be read or decoded. */
  readonly local: (ask: LocalAsk) => Effect.Effect<O.Option<ReadonlyArray<TaskFacts>>>
}

/**
 * The kept turbo times of a run.
 *
 * @category services
 */
export class RelevanceTimes extends Context.Service<RelevanceTimes, RelevanceTimesShape>()($I.id("RelevanceTimes")) {}

/** What `gh run download` says when the run holds none of the artifacts named: GitHub no longer has them. */
const noneHeld = (said: string): boolean =>
  Str.includes("no valid artifacts")(said) || Str.includes("no artifact matches")(said)

/**
 * The service over `gh`, the file system and the cache home.
 *
 * @category layers
 */
export const RelevanceTimesLive: Layer.Layer<RelevanceTimes, never, Repo | FileSystem.FileSystem | Path.Path> =
  Layer.effect(
    RelevanceTimes,
    Effect.gen(function* () {
      const repo = yield* Repo
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { fileOf, read: readKept, write } = yield* attemptStoreOf("ci-relevance")

      const kept: RelevanceTimesShape["kept"] = (attempt: AttemptRef) =>
        readKept({ attempt, decode: RunTimes.FromJson.decodeEffect }).pipe(
          Effect.map(O.filter((times: RunTimes) => times.version === runTimesVersion))
        )

      /** Writes a run attempt's facts, said on standard error when they cannot be. */
      const keep = Effect.fn("RelevanceTimes.keep")(function* (stored: {
        readonly attempt: AttemptRef
        readonly times: RunTimes
      }): Effect.fn.Return<void> {
        const file = fileOf(stored.attempt)
        if (O.isNone(file)) return
        yield* RunTimes.FromJson.encodeEffect(stored.times).pipe(
          Effect.flatMap((text) => write({ file: file.value, text })),
          Effect.catch((cause) =>
            Console.error(`The kept times of run ${stored.attempt.id} were read but not kept: ${cause.message}`)
          )
        )
      })

      /** The facts of one downloaded artifact: every turbo summary in its folder. */
      const jobTimesIn = Effect.fn("RelevanceTimes.jobTimesIn")(function* (input: {
        readonly artifact: string
        readonly dir: string
        readonly changed: ReadonlyArray<string>
      }): Effect.fn.Return<JobTimes, RepoError> {
        const names = yield* fs
          .readDirectory(input.dir, { recursive: true })
          .pipe(Effect.mapError(RepoError.fromPathError(input.dir)))
        const summaries = yield* Effect.forEach(
          A.filter(names, Str.endsWith(".json")),
          (name) => {
            const file = path.join(input.dir, name)
            return fs
              .readFileString(file)
              .pipe(Effect.flatMap(TurboRunTimes.FromJson.decodeEffect), Effect.mapError(RepoError.fromPathError(file)))
          },
          { concurrency: 1 }
        )
        return JobTimes.make({
          artifact: input.artifact,
          tasks: A.flatMap(summaries, (run) => taskFactsOf({ run, changed: input.changed }))
        })
      })

      const read: RelevanceTimesShape["read"] = Effect.fn("RelevanceTimes.read")(function* (
        ask: TimesAsk
      ): Effect.fn.Return<RunTimes, RepoError> {
        const step = `Downloading the kept turbo times of run ${ask.attempt.id}`
        const times = yield* Effect.scoped(
          Effect.gen(function* () {
            const dir = yield* fs
              .makeTempDirectoryScoped({ prefix: "beep-ci-relevance-" })
              .pipe(Effect.mapError(RepoError.fromPathError("a temporary folder")))
            const answer = yield* repo.run(
              "gh",
              [
                "run",
                "download",
                `${ask.attempt.id}`,
                "--repo",
                ask.attempt.repository,
                "--dir",
                dir,
                ...A.flatMap(ask.artifacts, (artifact) => ["--name", artifact])
              ],
              { stdin: "" }
            )
            if (answer.code !== 0) {
              if (noneHeld(answer.stderr)) return RunTimes.make({ jobs: [], missing: ask.artifacts })
              return yield* RepoError.make({
                path: "gh",
                message: `${step} failed (gh exited ${answer.code}): ${Str.trim(answer.stderr)}`
              })
            }
            // One artifact named is unpacked into the folder itself; several, each into a folder of its name.
            const placed = yield* Effect.forEach(
              ask.artifacts,
              (artifact) =>
                fs.exists(path.join(dir, artifact)).pipe(
                  Effect.orElseSucceed(() => false),
                  Effect.map((own) => ({
                    artifact,
                    at: own ? O.some(path.join(dir, artifact)) : ask.artifacts.length === 1 ? O.some(dir) : O.none()
                  }))
                ),
              { concurrency: 1 }
            )
            const jobs = yield* Effect.forEach(
              A.flatMap(placed, (one) =>
                one.at.pipe(
                  O.map((at) => ({ artifact: one.artifact, at })),
                  O.toArray
                )
              ),
              (one) => jobTimesIn({ artifact: one.artifact, dir: one.at, changed: ask.changed }),
              { concurrency: 1 }
            )
            const found = A.map(jobs, (job) => job.artifact)
            return RunTimes.make({
              jobs,
              missing: A.filter(ask.artifacts, (artifact) => !A.contains(found, artifact))
            })
          })
        )
        yield* keep({ attempt: ask.attempt, times })
        return times
      })

      const summaries: RelevanceTimesShape["summaries"] = Effect.fn("RelevanceTimes.summaries")(function* (
        worktree: string
      ): Effect.fn.Return<ReadonlyArray<KeptSummary>> {
        const folder = path.join(worktree, ".turbo", "runs")
        const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed(() => A.empty<string>()))
        const stated = yield* Effect.forEach(
          A.filter(names, Str.endsWith(".json")),
          (name) => {
            const file = path.join(folder, name)
            return fs.stat(file).pipe(
              Effect.map((info) =>
                pipe(
                  info.mtime,
                  O.flatMap((date) => DateTime.make(date)),
                  O.map((written) => KeptSummary.make({ worktree, file, written }))
                )
              ),
              Effect.orElseSucceed(() => O.none<KeptSummary>())
            )
          },
          { concurrency: 1 }
        )
        return A.getSomes(stated)
      })

      const local: RelevanceTimesShape["local"] = (ask: LocalAsk) =>
        fs.readFileString(ask.file).pipe(
          Effect.flatMap(TurboRunTimes.FromJson.decodeEffect),
          Effect.map((run) => O.some(taskFactsOf({ run, changed: ask.changed }))),
          Effect.orElseSucceed(() => O.none<ReadonlyArray<TaskFacts>>())
        )

      return RelevanceTimes.of({ kept, read, summaries, local })
    })
  )
