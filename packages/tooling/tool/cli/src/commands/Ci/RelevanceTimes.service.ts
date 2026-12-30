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
 * named, and two more for a run that ran again, to tell its latest attempt's artifacts from the ones before. The facts are kept under the cache home, `XDG_CACHE_HOME` when it names a folder, `$HOME/.cache` when not, at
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

import type { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import type { AttemptRef } from "./CensusCache.service.ts"
import { attemptStoreOf } from "./CensusCache.service.ts"
import { taskFactsOf } from "./Relevance.rules.ts"
import type { TaskFacts } from "./Relevance.schema.ts"
import { JobTimes, KeptSummary, RunTimes, TurboRunTimes, runTimesVersion } from "./Relevance.schema.ts"
import type { TimesOfJob } from "./TimesArtifacts.task.ts"
import { timesArtifactNames, timesArtifacts } from "./TimesArtifacts.task.ts"

/** What a read of a run's kept times is given. */
interface TimesAsk {
  /** The run attempt. */
  readonly attempt: AttemptRef
  /** The reached jobs that keep times, each with its artifact's name on a first attempt. */
  readonly jobs: ReadonlyArray<TimesOfJob>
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

/**
 * The service over `gh`, the file system and the cache home.
 *
 * @category layers
 */
export const RelevanceTimesLive: Layer.Layer<RelevanceTimes, never, Repo | FileSystem.FileSystem | Path.Path> =
  Layer.effect(
    RelevanceTimes,
    Effect.gen(function* () {
      const services = yield* Effect.context<Repo | FileSystem.FileSystem | Path.Path>()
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

      const read: RelevanceTimesShape["read"] = Effect.fn("RelevanceTimes.read")(function* (
        ask: TimesAsk
      ): Effect.fn.Return<RunTimes, RepoError> {
        const repository = O.some(ask.attempt.repository)
        const uploaded = yield* timesArtifactNames({
          run: ask.attempt.id,
          attempt: ask.attempt.attempt,
          repository,
          jobs: ask.jobs
        }).pipe(Effect.provideContext(services))
        const artifacts = A.dedupe(A.map(uploaded, ({ artifact }) => artifact))
        const held = A.isReadonlyArrayNonEmpty(artifacts)
          ? yield* timesArtifacts({
              run: ask.attempt.id,
              repository,
              artifacts,
              summary: (text) =>
                Effect.map(TurboRunTimes.FromJson.decodeEffect(text), (run) =>
                  taskFactsOf({ run, changed: ask.changed })
                )
            }).pipe(Effect.provideContext(services))
          : []
        // A later attempt's artifact has a name of its own; the facts are kept under the name the job's has on a first.
        const jobs = A.flatMap(ask.jobs, ({ job, artifact }) =>
          A.findFirst(uploaded, (one) => one.job === job).pipe(
            O.flatMap((own) => A.findFirst(held, (one) => one.artifact === own.artifact)),
            // Where the one check that ran died before turbo wrote anything, nothing was read of the job.
            O.filter(({ summaries: facts, partial }) => !partial || A.isReadonlyArrayNonEmpty(facts)),
            O.map(({ summaries: facts }) => JobTimes.make({ artifact, tasks: A.flatten(facts) })),
            O.toArray
          )
        )
        const found = A.map(jobs, ({ artifact }) => artifact)
        const times = RunTimes.make({
          jobs,
          missing: A.filter(
            A.map(ask.jobs, ({ artifact }) => artifact),
            (artifact) => !A.contains(found, artifact)
          )
        })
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
