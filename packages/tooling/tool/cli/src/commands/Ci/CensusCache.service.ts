/**
 * The census's cache of run attempts' jobs: the jobs of an attempt that has ended never change, so they are kept on
 * disk, one file an attempt, and a census over a window it read before makes only its listing calls.
 *
 * **Details**
 *
 * The files are under the cache home, `XDG_CACHE_HOME` when it names a folder, `$HOME/.cache` when not, at
 * `beep/ci-census/<owner>/<name>/<run id>-<attempt>.json`, each a page of jobs encoded with the census's own schema and
 * decoded with it on read. A file that does not decode is a miss, and is written over. An attempt with a job not yet
 * ended, or with no jobs, is read fresh each time and never kept. Where neither variable names a folder, nothing is
 * kept and every read is fresh.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import type { WorkflowJob } from "./Census.schema.ts"
import { JobsPage } from "./Census.schema.ts"

/**
 * An attempt of a run of a repository
 *
 * @category models
 */
export class AttemptRef extends S.Opaque<AttemptRef, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: S.String.pipe(S.annotateKey({ description: "The repository, <owner>/<name>" })),
    id: S.Int.pipe(S.annotateKey({ description: "The run's id" })),
    attempt: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The attempt, 1 for the run's first" })
    )
  }).pipe($I.annotate("AttemptRef", { description: "An attempt of a run of a repository" }))
) {}

export declare namespace AttemptRef {
  /**
   * `AttemptRef` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly id: number
    readonly attempt: number
  }
}

/** A read of an attempt's jobs through the cache: the attempt, and the read from GitHub when it is not kept. */
interface ThroughCache {
  readonly attempt: AttemptRef
  readonly fresh: Effect.Effect<ReadonlyArray<WorkflowJob>, RepoError>
}

/**
 * The census's cache of run attempts' jobs.
 *
 * @category services
 */
export interface CensusCacheShape {
  /** The jobs kept for an attempt; none when none are kept, or the file cannot be read or decoded. */
  readonly kept: (attempt: AttemptRef) => Effect.Effect<O.Option<ReadonlyArray<WorkflowJob>>>
  /**
   * The jobs of an attempt: the kept ones when there are, else the fresh read, kept when every job has ended. A file
   * that cannot be written costs the next census a call, and is said on standard error.
   */
  readonly through: (read: ThroughCache) => Effect.Effect<ReadonlyArray<WorkflowJob>, RepoError>
}

/**
 * The census's cache of run attempts' jobs.
 *
 * @category services
 */
export class CensusCache extends Context.Service<CensusCache, CensusCacheShape>()($I.id("CensusCache")) {}

/** A variable's value when it is set and names an absolute folder; none when not, or when it cannot be read. */
const folderVariable = (name: string) =>
  Config.String(name).pipe(
    Config.option,
    Effect.map(O.filter((value: string) => Str.startsWith("/")(value))),
    Effect.orElseSucceed(() => O.none<string>())
  )

/** A repository name that is safe as two folders: `<owner>/<name>`, letters, digits, `.`, `_` and `-`, no `..`. */
const safeRepository = (repository: string): boolean =>
  /^[\w.-]+\/[\w.-]+$/.test(repository) && !Str.includes("..")(repository)

/** Whether an attempt's jobs never change again: it has jobs, and each has ended. */
const ended = (jobs: ReadonlyArray<WorkflowJob>): boolean =>
  A.isReadonlyArrayNonEmpty(jobs) && A.every(jobs, (job) => O.isSome(job.completed_at))

const jobsJson = S.fromJsonString(JobsPage)

/**
 * The cache on disk, under the cache home the environment names, made over a file system and paths.
 *
 * @category constructors
 */
export const makeCensusCache: Effect.Effect<CensusCacheShape, never, FileSystem.FileSystem | Path.Path> = Effect.gen(
  function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const cacheHome = yield* folderVariable("XDG_CACHE_HOME")
    const home = yield* folderVariable("HOME")
    const folder = cacheHome.pipe(
      O.orElse(() => O.map(home, (dir) => path.join(dir, ".cache"))),
      O.map((cache) => path.join(cache, "beep", "ci-census"))
    )

    /** The file an attempt's jobs are kept in; none without a cache home or for a name that is not safe. */
    const fileOf = (attempt: AttemptRef): O.Option<string> =>
      folder.pipe(
        O.filter(() => safeRepository(attempt.repository)),
        O.map((root) => path.join(root, attempt.repository, `${attempt.id}-${attempt.attempt}.json`))
      )

    const kept: CensusCacheShape["kept"] = Effect.fn("CensusCache.kept")(function* (
      attempt: AttemptRef
    ): Effect.fn.Return<O.Option<ReadonlyArray<WorkflowJob>>> {
      const file = fileOf(attempt)
      if (O.isNone(file)) return O.none()
      return yield* fs.readFileString(file.value).pipe(
        Effect.flatMap(S.decodeEffect(jobsJson)),
        Effect.map((page) => O.some(page.jobs)),
        Effect.orElseSucceed(() => O.none<ReadonlyArray<WorkflowJob>>())
      )
    })

    /** Writes an attempt's jobs to its file, the folders made first. */
    const keep = Effect.fn("CensusCache.keep")(function* (stored: {
      readonly file: string
      readonly jobs: ReadonlyArray<WorkflowJob>
    }): Effect.fn.Return<void, PlatformError.PlatformError | S.SchemaError> {
      const text = yield* S.encodeEffect(jobsJson)(JobsPage.make({ jobs: stored.jobs }))
      yield* fs.makeDirectory(path.dirname(stored.file), { recursive: true })
      yield* fs.writeFileString(stored.file, text)
    })

    const through: CensusCacheShape["through"] = Effect.fn("CensusCache.through")(function* (
      read: ThroughCache
    ): Effect.fn.Return<ReadonlyArray<WorkflowJob>, RepoError> {
      const before = yield* kept(read.attempt)
      if (O.isSome(before)) return before.value
      const jobs = yield* read.fresh
      const file = fileOf(read.attempt)
      if (O.isSome(file) && ended(jobs)) {
        yield* keep({ file: file.value, jobs }).pipe(
          Effect.catch((cause) =>
            Console.error(
              `The jobs of run ${read.attempt.id}, attempt ${read.attempt.attempt}, were read but not kept in ${file.value}: ${cause.message}`
            )
          )
        )
      }
      return jobs
    })

    return CensusCache.of({ kept, through })
  }
)

/**
 * The cache on disk, under the cache home.
 *
 * @category layers
 */
export const CensusCacheLive: Layer.Layer<CensusCache, never, FileSystem.FileSystem | Path.Path> = Layer.effect(
  CensusCache,
  makeCensusCache
)
