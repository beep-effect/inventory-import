/**
 * `beep schema-idioms` programs: generate, write and check the committed
 * schema index, print one slice, and print the name-tell hints of a file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { schemaIdiomHints } from "./SchemaIdiomHints.rules.ts"
import { SchemaIdiomHintInput } from "./SchemaIdiomHints.schema.ts"
import { mapFileError } from "./SchemaIdioms.errors.ts"
import type { SchemaIdiomsLookupTopic, SchemaIndexFile } from "./SchemaIdioms.schema.ts"
import { SchemaIndexDrift } from "./SchemaIdioms.schema.ts"
import {
  SCHEMA_INDEX_DIRECTORY,
  lookupSliceFile,
  renderSchemaIdiomHints,
  renderSchemaIndexFiles
} from "./SchemaIdiomsRender.rules.ts"

const byFile: Order.Order<SchemaIndexDrift> = Order.mapInput(Order.String, (drift: SchemaIndexDrift) => drift.file)

/**
 * Extract the index from the installed effect and render its files.
 *
 * @param repoRoot - Absolute repository root.
 * @returns The eight slices and the README.
 * @category use-cases
 */
export const generateSchemaIndexFiles = Effect.fn("SchemaIdioms.generateSchemaIndexFiles")(function* (
  repoRoot: string
): Effect.fn.Return<ReadonlyArray<SchemaIndexFile>, RepoError, FileSystem.FileSystem | Path.Path> {
  const { extractSchemaIndex } = yield* Effect.promise(() => import("./SchemaIndexExtract.task.ts"))
  const index = yield* extractSchemaIndex(repoRoot)
  return renderSchemaIndexFiles(index)
})

const indexDirectory = Effect.fn("SchemaIdioms.indexDirectory")(function* (
  repoRoot: string
): Effect.fn.Return<string, never, Path.Path> {
  const path = yield* Path.Path
  return path.join(repoRoot, SCHEMA_INDEX_DIRECTORY)
})

const indexLocation = Effect.fnUntraced(function* (
  repoRoot: string
): Effect.fn.Return<
  { readonly fs: FileSystem.FileSystem; readonly path: Path.Path; readonly directory: string },
  never,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* indexDirectory(repoRoot)
  return { fs, path, directory }
})

const committedMarkdown = Effect.fn("SchemaIdioms.committedMarkdown")(function* (
  directory: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const exists = yield* fs.exists(directory).pipe(mapFileError(`could not stat ${SCHEMA_INDEX_DIRECTORY}`))
  if (!exists) {
    return A.empty<string>()
  }
  const names = yield* fs.readDirectory(directory).pipe(mapFileError(`could not list ${SCHEMA_INDEX_DIRECTORY}`))
  return A.filter(names, Str.endsWith(".md"))
})

/**
 * Compare the committed index directory against generated files.
 *
 * @param repoRoot - Absolute repository root.
 * @param files - The files the installed effect generates.
 * @returns Every drift, sorted by file name; empty when the directory is current.
 * @category use-cases
 */
export const diffSchemaIndexFiles: {
  (
    files: ReadonlyArray<SchemaIndexFile>
  ): (repoRoot: string) => Effect.Effect<ReadonlyArray<SchemaIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
  (
    repoRoot: string,
    files: ReadonlyArray<SchemaIndexFile>
  ): Effect.Effect<ReadonlyArray<SchemaIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  Effect.fn("SchemaIdioms.diffSchemaIndexFiles")(function* (
    repoRoot: string,
    files: ReadonlyArray<SchemaIndexFile>
  ): Effect.fn.Return<ReadonlyArray<SchemaIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path> {
    const { fs, path, directory } = yield* indexLocation(repoRoot)
    const committed = yield* committedMarkdown(directory)
    const generatedNames = HashSet.fromIterable(A.map(files, (file) => file.file))
    const generatedDrift = yield* Effect.forEach(
      files,
      Effect.fnUntraced(function* (file): Effect.fn.Return<O.Option<SchemaIndexDrift>, RepoError> {
        if (!A.contains(committed, file.file)) {
          return SchemaIndexDrift.makeOption({ file: file.file, change: "missing" })
        }
        const text = yield* fs
          .readFileString(path.join(directory, file.file))
          .pipe(mapFileError(`could not read ${file.file}`))
        return text === file.content
          ? O.none<SchemaIndexDrift>()
          : SchemaIndexDrift.makeOption({ file: file.file, change: "changed" })
      }),
      { concurrency: 1 }
    )
    const extra = A.map(
      A.filter(committed, (name) => !HashSet.has(generatedNames, name)),
      (name) => SchemaIndexDrift.make({ file: name, change: "extra" })
    )
    return A.sort(A.appendAll(A.getSomes(generatedDrift), extra), byFile)
  })
)

/**
 * Write the generated files into the index directory and delete committed
 * Markdown files nothing generates.
 *
 * @param repoRoot - Absolute repository root.
 * @param files - The files to write.
 * @returns The drift that was repaired.
 * @category use-cases
 */
export const writeSchemaIndexFiles: {
  (
    files: ReadonlyArray<SchemaIndexFile>
  ): (repoRoot: string) => Effect.Effect<ReadonlyArray<SchemaIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
  (
    repoRoot: string,
    files: ReadonlyArray<SchemaIndexFile>
  ): Effect.Effect<ReadonlyArray<SchemaIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  Effect.fn("SchemaIdioms.writeSchemaIndexFiles")(function* (
    repoRoot: string,
    files: ReadonlyArray<SchemaIndexFile>
  ): Effect.fn.Return<ReadonlyArray<SchemaIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path> {
    const { fs, path, directory } = yield* indexLocation(repoRoot)
    const drift = yield* diffSchemaIndexFiles(repoRoot, files)
    yield* fs
      .makeDirectory(directory, { recursive: true })
      .pipe(mapFileError(`could not create ${SCHEMA_INDEX_DIRECTORY}`))
    const extra = A.filter(drift, (entry) => entry.change === "extra")
    const staleNames = HashSet.fromIterable(
      A.map(
        A.filter(drift, (entry) => entry.change !== "extra"),
        (entry) => entry.file
      )
    )
    yield* Effect.forEach(
      A.filter(files, (file) => HashSet.has(staleNames, file.file)),
      (file) =>
        fs
          .writeFileString(path.join(directory, file.file), file.content)
          .pipe(mapFileError(`could not write ${file.file}`)),
      { concurrency: 1, discard: true }
    )
    yield* Effect.forEach(
      extra,
      (entry) => fs.remove(path.join(directory, entry.file)).pipe(mapFileError(`could not remove ${entry.file}`)),
      { concurrency: 1, discard: true }
    )
    return drift
  })
)

/**
 * Read the committed slice a lookup topic names.
 *
 * @param repoRoot - Absolute repository root.
 * @param topic - The wire type or role topic.
 * @returns The slice's Markdown text.
 * @category use-cases
 */
export const readSchemaIndexSlice: {
  (
    topic: SchemaIdiomsLookupTopic
  ): (repoRoot: string) => Effect.Effect<string, RepoError, FileSystem.FileSystem | Path.Path>
  (
    repoRoot: string,
    topic: SchemaIdiomsLookupTopic
  ): Effect.Effect<string, RepoError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  Effect.fn("SchemaIdioms.readSchemaIndexSlice")(function* (
    repoRoot: string,
    topic: SchemaIdiomsLookupTopic
  ): Effect.fn.Return<string, RepoError, FileSystem.FileSystem | Path.Path> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const file = lookupSliceFile(topic)
    const directory = yield* indexDirectory(repoRoot)
    return yield* fs
      .readFileString(path.join(directory, file))
      .pipe(
        mapFileError(`could not read ${SCHEMA_INDEX_DIRECTORY}/${file}; run bun run beep schema-idioms index --write`)
      )
  })
)

/**
 * Read one file and render its name-tell hints as the advisory message.
 *
 * @param file - Path of the TypeScript file, absolute or relative to the working directory.
 * @returns The message, or none when the file has no hints.
 * @category use-cases
 */
export const hintSchemaIdiomsFile = Effect.fn("SchemaIdioms.hintSchemaIdiomsFile")(function* (
  file: string
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const text = yield* repo.text(repo.resolve(file)).pipe(mapFileError(`could not read ${file}`))
  return pipe(SchemaIdiomHintInput.make({ file, text, written: O.none() }), schemaIdiomHints, renderSchemaIdiomHints)
})
