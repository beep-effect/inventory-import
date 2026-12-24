/**
 * The census's cache of run attempts' jobs: the jobs of an attempt of a completed run never change, so they are kept
 * on disk, one file an attempt, and a census over a window it read before makes only its listing calls.
 *
 * **Details**
 *
 * The files are under the cache home, `XDG_CACHE_HOME` when it names a folder, `$HOME/.cache` when not, at
 * `beep/ci-census/<owner>/<name>/<run id>-<attempt>.json`, each a page of jobs encoded with the census's own schema and
 * decoded with it on read. A file that does not decode is a miss, and is written over. Where neither variable names a
 * folder, nothing is kept and every read is fresh.
 *
 * **Gotchas**
 *
 * The cache is asked only for an attempt of a run the listing gave as completed, and keeps whatever GitHub says of
 * it: no jobs, or a job with no time of completion, as well. A completed run cancelled before a job started says
 * that for good, so refusing to keep it made every census read it again.
 *
 * @packageDocumentation
 */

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
 * @see {@link AttemptRef.Encoded} for fields such as `repository` and `id`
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
   * @see {@link AttemptRef} for the schema that checks fields such as `repository` and `id`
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
   * The jobs of an attempt of a completed run: the kept ones when there are, else the fresh read, which is kept. A
   * file that cannot be written costs the next census a call, and is said on standard error.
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

/**
 * One file for each run attempt, under a folder of the cache home: where an attempt's file is, and what it holds.
 *
 * @category models
 */
export interface AttemptStore {
  /** The file an attempt is kept in; none without a cache home or for a repository name that is not safe. */
  readonly fileOf: (attempt: AttemptRef) => O.Option<string>
  /** What an attempt's file holds, decoded; none when there is no file, or it cannot be read or decoded. */
  readonly read: <A, E>(input: {
    readonly attempt: AttemptRef
    readonly decode: (text: string) => Effect.Effect<A, E>
  }) => Effect.Effect<O.Option<A>>
}

/**
 * The store of one file for each run attempt under `beep/<folder>/<owner>/<name>/<run id>-<attempt>.json` of the cache
 * home: `XDG_CACHE_HOME` when it names a folder, `$HOME/.cache` when not, and nowhere when neither does.
 *
 * @category constructors
 */
export const attemptStoreOf = Effect.fn("CensusCache.attemptStoreOf")(function* (
  folderName: string
): Effect.fn.Return<AttemptStore, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const cacheHome = yield* folderVariable("XDG_CACHE_HOME")
  const home = yield* folderVariable("HOME")
  const folder = cacheHome.pipe(
    O.orElse(() => O.map(home, (dir) => path.join(dir, ".cache"))),
    O.map((cache) => path.join(cache, "beep", folderName))
  )
  const fileOf: AttemptStore["fileOf"] = (attempt) =>
    folder.pipe(
      O.filter(() => safeRepository(attempt.repository)),
      O.map((root) => path.join(root, attempt.repository, `${attempt.id}-${attempt.attempt}.json`))
    )
  const read: AttemptStore["read"] = ({ attempt, decode }) =>
    O.match(fileOf(attempt), {
      onNone: () => Effect.succeedNone,
      onSome: (file) =>
        fs.readFileString(file).pipe(
          Effect.flatMap(decode),
          Effect.asSome,
          Effect.orElseSucceed(() => O.none())
        )
    })
  return { fileOf, read }
})

/**
 * The cache on disk, under the cache home the environment names, made over a file system and paths.
 *
 * @category constructors
 */
export const makeCensusCache: Effect.Effect<CensusCacheShape, never, FileSystem.FileSystem | Path.Path> = Effect.gen(
  function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const { fileOf, read } = yield* attemptStoreOf("ci-census")

    const kept: CensusCacheShape["kept"] = (attempt: AttemptRef) =>
      read({ attempt, decode: (text) => JobsPage.FromJson.decodeEffect(text).pipe(Effect.map((page) => page.jobs)) })

    /** Writes an attempt's jobs to its file, the folders made first. */
    const keep = Effect.fn("CensusCache.keep")(function* (stored: {
      readonly file: string
      readonly jobs: ReadonlyArray<WorkflowJob>
    }): Effect.fn.Return<void, PlatformError.PlatformError | S.SchemaError> {
      const text = yield* JobsPage.FromJson.encodeEffect(JobsPage.make({ jobs: stored.jobs }))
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
      if (O.isSome(file)) {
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
