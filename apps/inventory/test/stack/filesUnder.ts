/**
 * The files a running local stack keeps under a folder, and which of them hold a text. The stack writes while it is
 * read: SQLite deletes a database's `-wal` and `-shm` files when its last connection closes, so a file can go between
 * the listing that names it and the call that opens it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { FileType } from "@beep/schema/FileType"

/** A path that was gone when it was reached, and the refusal that said so. */
interface Gone {
  readonly path: string
  readonly error: PlatformError.PlatformError
}

/** What a path that is there gave, or the path that was gone. */
type Reached<Value> = Result.Result<Value, Gone>

/** The files under a path that is there. Each path inside that is gone by then is one refusal in the answer. */
const filesIn = Effect.fnUntraced(function* (
  path: string
): Effect.fn.Return<ReadonlyArray<Reached<string>>, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const info = yield* fs.stat(path)
  if (FileType.is.File(info.type)) return A.of(Result.succeed(path))
  if (!FileType.is.Directory(info.type)) return A.empty()
  const names = yield* fs.readDirectory(path)
  const nested = yield* Effect.forEach(names, (name) => walk(`${path}/${name}`), { concurrency: 1 })
  return A.flatten(nested)
})

/**
 * Every file under `path`, and the refusal of each path that was gone when it was reached; any other refusal fails.
 * Walked a folder at a time: the file system the harness provides lists nothing with `recursive` (seen: a folder
 * holding a database answered an empty list).
 */
const walk = (
  path: string
): Effect.Effect<ReadonlyArray<Reached<string>>, PlatformError.PlatformError, FileSystem.FileSystem> =>
  filesIn(path).pipe(
    Effect.catchReason("PlatformError", "NotFound", (_, error) => Effect.succeed([Result.fail({ path, error })]))
  )

/** Every file under `dir`. What goes while it is walked counts as not there, and so does `dir` itself. */
export const filesUnder = (
  dir: string
): Effect.Effect<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem> =>
  walk(dir).pipe(Effect.map(A.getSuccesses))

/** What a search looks for, and the folder it looks under. */
interface Search {
  readonly dir: string
  readonly text: string
}

/** The database a `-wal` or `-shm` file belongs to. */
const databaseOf = (path: string): O.Option<string> =>
  A.findFirst(["-wal", "-shm"], (suffix) => Str.endsWith(suffix)(path)).pipe(
    O.map((suffix) => Str.slice(0, -suffix.length)(path))
  )

/**
 * The files of one walk that hold the text. When none does, it fails for a file that was gone, since that proves
 * nothing, except for a `-wal` or `-shm` file whose database this search read. SQLite deletes the two after a last
 * checkpoint has copied the `-wal` file's pages into the database, and the database is always read after the loss.
 */
const searchOnce = Effect.fnUntraced(function* (
  search: Search
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const walked = yield* walk(search.dir)
  const [listed, gone] = A.separate(walked)
  const read = (
    path: string
  ): Effect.Effect<Reached<{ readonly path: string; readonly holds: boolean }>, PlatformError.PlatformError> =>
    fs.readFile(path).pipe(
      Effect.map((bytes) => new TextDecoder("latin1").decode(bytes)),
      Effect.map((content) => Result.succeed({ path, holds: Str.includes(search.text)(content) })),
      Effect.catchReason("PlatformError", "NotFound", (_, error) => Effect.succeed(Result.fail({ path, error })))
    )
  // Backwards by name and after the whole walk, so a database is read after its `-wal` file was read or found gone.
  // SQLite moves pages from the second to the first: what has left the one by then is in the other.
  const reads = yield* Effect.forEach(A.sort(listed, Order.flip(Order.String)), read, { concurrency: 1 })
  const [found, goneSince] = A.separate(reads)
  const holding = A.map(
    A.filter(found, (file) => file.holds),
    (file) => file.path
  )
  if (A.isReadonlyArrayEmpty(holding)) {
    const wasRead = (path: string) => A.some(found, (file) => file.path === path)
    const unsettled = A.filter(A.appendAll(gone, goneSince), ({ path }) => !O.exists(databaseOf(path), wasRead))
    yield* Effect.forEach(unsettled, ({ error }) => Effect.fail(error), { concurrency: 1, discard: true })
  }
  return holding
})

/**
 * The files under `dir` that hold `text`. "None" is said only by a search that left no loss open. The `-wal` and `-shm`
 * files of a running stack go at any time, and reading their database settles that. When any other file was gone, or
 * the database too, what it held may be in a file already read, or in one the walk did not list, so the folder is
 * walked and read again. After five such searches it fails with the last refusal, which names the file. Any other
 * refusal, such as a denied one, is repeated the same way and fails too.
 */
export const filesHolding = (
  search: Search
): Effect.Effect<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem> =>
  searchOnce(search).pipe(Effect.retry({ times: 4 }))
