/**
 * The map store's files and the repository's tracked files, as `map validate` reads and writes them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { FileType } from "@beep/schema/FileType"

import { outsideGit } from "./RawFolder.task.ts"
import { StoreError } from "./Store.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Read and write the store, list the repository's tracked files, and tell whether a path is inside a repository.
 *
 * @category services
 */
export interface MapStoreShape {
  /** Every regular file under the folder, as a path relative to it with `/` between its parts, sorted. */
  readonly files: (folder: string) => Effect.Effect<ReadonlyArray<string>, StoreError>
  /** The file's text, read whole. */
  readonly read: (file: string) => Effect.Effect<string, StoreError>
  /** Replace the file: its folder made if missing, written beside it first, then renamed over it, owner-only. */
  readonly replace: (input: { readonly file: string; readonly text: string }) => Effect.Effect<void, StoreError>
  /** The tracked files of the repository the folder is in, all of them, relative to its root, from `git ls-files`. */
  readonly tracked: (repository: string) => Effect.Effect<ReadonlyArray<string>, StoreError>
  /**
   * True when the path, or a folder above it, is a Git repository, as written or where its links lead. The path need
   * not exist.
   */
  readonly inRepository: (path: string) => Effect.Effect<boolean, StoreError>
}

const failure = (message: string) => () => StoreError.make({ message })

/**
 * The map store on disk
 *
 * **Details**
 *
 * The live layer reads and writes through the file system and runs `git ls-files -z` for the tracked files. A test
 * gives its own layer, to plant a tracked file without a repository.
 *
 * @category services
 */
export class MapStore extends Context.Service<MapStore, MapStoreShape>()($I.id("MapStore")) {
  /** Keep the store on disk, and ask Git for the tracked files. */
  static readonly layer: Layer.Layer<
    MapStore,
    never,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > = Layer.effect(
    MapStore,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const files: MapStoreShape["files"] = Effect.fn("MapStore.files")(function* (
        folder: string
      ): Effect.fn.Return<ReadonlyArray<string>, StoreError> {
        const unreadable = failure(`Could not list the store ${folder}`)
        const entries = yield* fs.readDirectory(folder, { recursive: true }).pipe(Effect.mapError(unreadable))
        const regular = yield* Effect.filter(
          entries,
          (entry) =>
            fs
              .stat(paths.join(folder, entry))
              .pipe(Effect.mapBoth({ onSuccess: (info) => FileType.is.File(info.type), onFailure: unreadable })),
          { concurrency: 8 }
        )
        return A.sort(
          A.map(regular, (entry) => A.join(Str.split(entry, paths.sep), "/")),
          Order.String
        )
      })
      const read: MapStoreShape["read"] = (file) =>
        fs.readFileString(file).pipe(Effect.mapError(failure(`Could not read ${file}`)))
      const replace: MapStoreShape["replace"] = Effect.fn("MapStore.replace")(function* ({
        file,
        text
      }): Effect.fn.Return<void, StoreError> {
        const unwritable = failure(`Could not write ${file}`)
        const folder = paths.dirname(file)
        yield* fs.makeDirectory(folder, { recursive: true, mode: 0o700 }).pipe(Effect.mapError(unwritable))
        const beside = paths.join(folder, `.${paths.basename(file)}.writing`)
        yield* fs.writeFileString(beside, text, { mode: 0o600 }).pipe(Effect.mapError(unwritable))
        yield* fs.rename(beside, file).pipe(Effect.mapError(unwritable))
      })
      const tracked: MapStoreShape["tracked"] = Effect.fn("MapStore.tracked")(function* (
        repository: string
      ): Effect.fn.Return<ReadonlyArray<string>, StoreError> {
        const unlisted = failure(`Could not list the tracked files of ${repository} with git`)
        const listed = yield* Effect.scoped(
          Effect.gen(function* () {
            const handle = yield* spawner.spawn(
              // `:/` and --full-name list the whole repository from the root, from any folder inside it.
              ChildProcess.make("git", ["ls-files", "-z", "--full-name", "--", ":/"], {
                cwd: repository,
                stdout: "pipe",
                stderr: "ignore"
              })
            )
            const out = yield* handle.stdout.pipe(Stream.decodeText(), Stream.mkString)
            const code = yield* handle.exitCode
            return { out, code }
          })
        ).pipe(Effect.mapError(unlisted))
        if (listed.code !== 0) return yield* unlisted()
        return A.filter(Str.split(listed.out, "\u0000"), Str.isNonEmpty)
      })
      // The folder as written, and where it really is: its nearest existing folder with every link resolved, and the
      // rest of the path, which does not exist yet, below that.
      const physical = Effect.fnUntraced(function* (
        folder: string
      ): Effect.fn.Return<string, PlatformError.PlatformError> {
        let existing = folder
        while (!(yield* fs.exists(existing))) existing = paths.dirname(existing)
        const real = yield* fs.realPath(existing)
        return paths.resolve(real, paths.relative(existing, folder))
      })
      const inRepository: MapStoreShape["inRepository"] = (path) => {
        const folder = paths.dirname(paths.resolve(path))
        return physical(folder).pipe(
          Effect.flatMap((real) =>
            Effect.forEach(A.dedupe([folder, real]), outsideGit, { concurrency: 1, discard: true })
          ),
          Effect.as(false),
          Effect.catch((error) =>
            P.isString(error) ? Effect.succeed(true) : Effect.fail(failure(`Could not look above ${path}`)())
          ),
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, paths)
        )
      }
      return MapStore.of({ files, read, replace, tracked, inRepository })
    })
  )
}
