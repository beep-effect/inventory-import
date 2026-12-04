/**
 * Compare a committed Markdown index folder with the files its generator produces, rewrite it to match them, and
 * read the `package.json` of an installed package the generators start from. The generated idiom indexes
 * (`beep schema-idioms index`, `beep effect-idioms index`) share these programs. The rule not to break: only `.md`
 * files of the folder take part, so a rewrite never removes anything else.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { mapFileError } from "./IdiomIndex.errors.ts"
import type { IdiomIndexDirectory, IdiomIndexFile } from "./IdiomIndex.schema.ts"
import { IdiomIndexDrift, IdiomIndexDriftChange } from "./IdiomIndex.schema.ts"

const byFile: Order.Order<IdiomIndexDrift> = Order.mapInput(Order.String, (drift: IdiomIndexDrift) => drift.file)

const openIndexFolder = Effect.fn("IdiomIndex.openIndexFolder")(function* (
  self: IdiomIndexDirectory
): Effect.fn.Return<
  { readonly fs: FileSystem.FileSystem; readonly path: Path.Path; readonly absolute: string },
  never,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return { fs, path, absolute: path.join(self.repoRoot, self.directory) }
})

const committedMarkdown = Effect.fn("IdiomIndex.committedMarkdown")(function* (
  self: IdiomIndexDirectory
): Effect.fn.Return<ReadonlyArray<string>, RepoError, FileSystem.FileSystem | Path.Path> {
  const { fs, absolute } = yield* openIndexFolder(self)
  const exists = yield* fs.exists(absolute).pipe(mapFileError(`could not stat ${self.directory}`))
  if (!exists) {
    return A.empty<string>()
  }
  const names = yield* fs.readDirectory(absolute).pipe(mapFileError(`could not list ${self.directory}`))
  return A.filter(names, Str.endsWith(".md"))
})

/**
 * Compare a committed index folder against generated files.
 *
 * **Details**
 *
 * Only `.md` files of the folder take part: a generated file that is not committed is `missing`, one whose text
 * differs is `changed`, and a committed Markdown file nothing generates is `extra`. A folder that does not exist
 * reports every generated file as missing.
 *
 * `self` — The index folder.
 *
 * `files` — The files the generator produces.
 *
 * Returns every drift, sorted by file name; empty when the folder is current.
 *
 *
 * @category use-cases
 */
export const diffIdiomIndexDirectory: {
  (
    files: ReadonlyArray<IdiomIndexFile>
  ): (
    self: IdiomIndexDirectory
  ) => Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
  (
    self: IdiomIndexDirectory,
    files: ReadonlyArray<IdiomIndexFile>
  ): Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  Effect.fn("IdiomIndex.diffIdiomIndexDirectory")(function* (
    self: IdiomIndexDirectory,
    files: ReadonlyArray<IdiomIndexFile>
  ): Effect.fn.Return<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path> {
    const { fs, path, absolute } = yield* openIndexFolder(self)
    const committed = yield* committedMarkdown(self)
    const generatedNames = HashSet.fromIterable(A.map(files, (file) => file.file))
    const generatedDrift = yield* Effect.forEach(
      files,
      Effect.fnUntraced(function* (file): Effect.fn.Return<O.Option<IdiomIndexDrift>, RepoError> {
        if (!A.contains(committed, file.file)) {
          return O.some(IdiomIndexDrift.make({ file: file.file, change: "Missing" }))
        }
        const text = yield* fs
          .readFileString(path.join(absolute, file.file))
          .pipe(mapFileError(`could not read ${file.file}`))
        return text === file.content
          ? O.none<IdiomIndexDrift>()
          : O.some(IdiomIndexDrift.make({ file: file.file, change: "Changed" }))
      }),
      { concurrency: 1 }
    )
    const extra = A.map(
      A.filter(committed, (name) => !HashSet.has(generatedNames, name)),
      (name) => IdiomIndexDrift.make({ file: name, change: "Extra" })
    )
    return A.sort(A.appendAll(A.getSomes(generatedDrift), extra), byFile)
  })
)

/**
 * Write the generated files into the index folder and delete committed Markdown files nothing generates.
 *
 * **Details**
 *
 * Only missing and changed files are written; the folder is made first when it does not exist. Files other than
 * `.md` are left alone.
 *
 * `self` — The index folder.
 *
 * `files` — The files to write.
 *
 * Returns the drift that was repaired.
 *
 *
 * @category use-cases
 */
export const writeIdiomIndexDirectory: {
  (
    files: ReadonlyArray<IdiomIndexFile>
  ): (
    self: IdiomIndexDirectory
  ) => Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
  (
    self: IdiomIndexDirectory,
    files: ReadonlyArray<IdiomIndexFile>
  ): Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  Effect.fn("IdiomIndex.writeIdiomIndexDirectory")(function* (
    self: IdiomIndexDirectory,
    files: ReadonlyArray<IdiomIndexFile>
  ): Effect.fn.Return<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path> {
    const { fs, path, absolute } = yield* openIndexFolder(self)
    const drift = yield* diffIdiomIndexDirectory(self, files)
    yield* fs.makeDirectory(absolute, { recursive: true }).pipe(mapFileError(`could not create ${self.directory}`))
    const isExtra = (entry: IdiomIndexDrift): boolean => IdiomIndexDriftChange.is.Extra(entry.change)
    const extra = A.filter(drift, isExtra)
    const staleNames = HashSet.fromIterable(
      A.map(
        A.filter(drift, (entry) => !isExtra(entry)),
        (entry) => entry.file
      )
    )
    yield* Effect.forEach(
      A.filter(files, (file) => HashSet.has(staleNames, file.file)),
      (file) =>
        fs
          .writeFileString(path.join(absolute, file.file), file.content)
          .pipe(mapFileError(`could not write ${file.file}`)),
      { concurrency: 1, discard: true }
    )
    yield* Effect.forEach(
      extra,
      (entry) => fs.remove(path.join(absolute, entry.file)).pipe(mapFileError(`could not remove ${entry.file}`)),
      { concurrency: 1, discard: true }
    )
    return drift
  })
)

/**
 * Read the `package.json` of an installed package and decode the fields a generator needs.
 *
 * **Details**
 *
 * A missing file, unreadable JSON and a schema mismatch all fail with the same message, followed by the cause, so
 * each caller names what it was reading.
 *
 * `self` — The installed package's folder, absolute.
 *
 * `schema` — The manifest fields to decode.
 *
 * `message` — The failure's sentence.
 *
 * Returns the decoded manifest fields.
 *
 *
 * @category use-cases
 */
export const readPackageManifest: {
  <Ty>(
    schema: S.Decoder<Ty>,
    message: string
  ): (self: string) => Effect.Effect<Ty, RepoError, FileSystem.FileSystem | Path.Path>
  <Ty>(
    self: string,
    schema: S.Decoder<Ty>,
    message: string
  ): Effect.Effect<Ty, RepoError, FileSystem.FileSystem | Path.Path>
} = dual(
  3,
  Effect.fn("IdiomIndex.readPackageManifest")(function* <Ty>(
    self: string,
    schema: S.Decoder<Ty>,
    message: string
  ): Effect.fn.Return<Ty, RepoError, FileSystem.FileSystem | Path.Path> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    return yield* fs
      .readFileString(path.join(self, "package.json"))
      .pipe(Effect.flatMap(S.decodeUnknownEffect(S.fromJsonString(schema))), mapFileError(message))
  })
)
