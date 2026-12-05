/**
 * `beep schema-idioms` programs: generate, write and check the committed
 * schema index, print one slice, and print the name-tell hints of a file.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { mapFileError } from "../IdiomIndex/IdiomIndex.errors.ts"
import type { IdiomIndexDrift, IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
import { IdiomIndexDirectory } from "../IdiomIndex/IdiomIndex.schema.ts"
import { diffIdiomIndexDirectory, writeIdiomIndexDirectory } from "../IdiomIndex/IdiomIndex.task.ts"
import { schemaIdiomHints } from "./SchemaIdiomHints.rules.ts"
import { SchemaIdiomHintInput } from "./SchemaIdiomHints.schema.ts"
import type { SchemaIdiomsLookupTopic } from "./SchemaIdioms.schema.ts"
import {
  SCHEMA_INDEX_DIRECTORY,
  lookupSliceFile,
  renderSchemaIdiomHints,
  renderSchemaIndexFiles
} from "./SchemaIdiomsRender.rules.ts"

/** The extractor `generateSchemaIndexFiles` loads lazily, as a refusal names it. */
const extractorFile = "packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIndexExtract.task.ts"

const schemaIndexDirectory = (repoRoot: string): IdiomIndexDirectory =>
  IdiomIndexDirectory.make({ repoRoot, directory: SCHEMA_INDEX_DIRECTORY })

/**
 * Extract the index from the installed effect and render its files.
 *
 * **Details**
 *
 * `repoRoot` — Absolute repository root.
 *
 * Returns the eight slices and the README.
 *
 *
 * @category programs
 */
export const generateSchemaIndexFiles = Effect.fn("SchemaIdioms.generateSchemaIndexFiles")(function* (
  repoRoot: string
): Effect.fn.Return<ReadonlyArray<IdiomIndexFile>, RepoError, FileSystem.FileSystem | Path.Path> {
  // Loaded when the index is generated, not when the CLI starts. A missing extractor or one of its dependencies is a
  // refusal naming the extractor, as any file the command cannot use is, not a defect.
  const { extractSchemaIndex } = yield* Effect.tryPromise({
    try: () => import("./SchemaIndexExtract.task.ts"),
    catch: (cause) =>
      RepoError.make({
        path: extractorFile,
        message: `${extractorFile}, the schema index extractor, could not be loaded: ${Formatter.format(cause)}`
      })
  })
  const index = yield* extractSchemaIndex(repoRoot)
  return renderSchemaIndexFiles(index)
})

const indexDirectory = Effect.fn("SchemaIdioms.indexDirectory")(function* (
  repoRoot: string
): Effect.fn.Return<string, never, Path.Path> {
  const path = yield* Path.Path
  return path.join(repoRoot, SCHEMA_INDEX_DIRECTORY)
})

/**
 * Compare the committed index directory against generated files.
 *
 * **Details**
 *
 * `repoRoot` — Absolute repository root.
 *
 * `files` — The files the installed effect generates.
 *
 * Returns every drift, sorted by file name; empty when the directory is current.
 *
 *
 * @category programs
 */
export const diffSchemaIndexFiles: {
  /**
   * Data-last. Recognizing a changed index page.
   *
   * **Example** (Recognizing a changed index page)
   *
   * ```ts
   * import { diffSchemaIndexFiles } from "./SchemaIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
   * import { SCHEMA_INDEX_DIRECTORY } from "./SchemaIdiomsRender.rules.ts"
   *
   * const folder = SCHEMA_INDEX_DIRECTORY
   * const page = IdiomIndexFile.make({ file: "wire-number.md", entries: 1, content: "# Reference" })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const drift = yield* diffSchemaIndexFiles([page])(repo.root)
   *   return drift[0]?.change
   * })
   * const result = await Effect.runPromise(inTree({ [folder + "/" + page.file]: "# Older" }, task))
   * result // => "Changed"
   * ```
   */
  (
    files: ReadonlyArray<IdiomIndexFile>
  ): (repoRoot: string) => Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
  /**
   * Data-first. Reporting a missing generated page.
   *
   * **Example** (Reporting a missing generated page)
   *
   * ```ts
   * import { diffSchemaIndexFiles } from "./SchemaIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
   * import { SCHEMA_INDEX_DIRECTORY } from "./SchemaIdiomsRender.rules.ts"
   *
   * const folder = SCHEMA_INDEX_DIRECTORY
   * const page = IdiomIndexFile.make({ file: "wire-number.md", entries: 1, content: "# Reference" })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const drift = yield* diffSchemaIndexFiles(repo.root, [page])
   *   return drift[0]?.change
   * })
   * const result = await Effect.runPromise(inTree({ [folder + "/notes.txt"]: "kept" }, task))
   * result // => "Missing"
   * ```
   */
  (
    repoRoot: string,
    files: ReadonlyArray<IdiomIndexFile>
  ): Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  (
    repoRoot: string,
    files: ReadonlyArray<IdiomIndexFile>
  ): Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path> =>
    diffIdiomIndexDirectory(schemaIndexDirectory(repoRoot), files)
)

/**
 * Write the generated files into the index directory and delete committed
 * Markdown files nothing generates.
 *
 * **Details**
 *
 * `repoRoot` — Absolute repository root.
 *
 * `files` — The files to write.
 *
 * Returns the drift that was repaired.
 *
 *
 * @category programs
 */
export const writeSchemaIndexFiles: {
  /**
   * Data-last. Leaving an up-to-date index alone.
   *
   * **Example** (Leaving an up-to-date index alone)
   *
   * ```ts
   * import { writeSchemaIndexFiles } from "./SchemaIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
   * import { SCHEMA_INDEX_DIRECTORY } from "./SchemaIdiomsRender.rules.ts"
   *
   * const folder = SCHEMA_INDEX_DIRECTORY
   * const page = IdiomIndexFile.make({ file: "wire-number.md", entries: 1, content: "# Reference" })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   return yield* writeSchemaIndexFiles([page])(repo.root)
   * })
   * const result = await Effect.runPromise(inTree({ [folder + "/" + page.file]: page.content }, task))
   * result // => []
   * ```
   */
  (
    files: ReadonlyArray<IdiomIndexFile>
  ): (repoRoot: string) => Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
  /**
   * Data-first. Writing a missing index page.
   *
   * **Example** (Writing a missing index page)
   *
   * ```ts
   * import { writeSchemaIndexFiles } from "./SchemaIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
   * import { SCHEMA_INDEX_DIRECTORY } from "./SchemaIdiomsRender.rules.ts"
   *
   * const folder = SCHEMA_INDEX_DIRECTORY
   * const page = IdiomIndexFile.make({ file: "wire-number.md", entries: 1, content: "# Reference" })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   yield* writeSchemaIndexFiles(repo.root, [page])
   *   return yield* repo.text(repo.join(repo.root, folder, page.file))
   * })
   * const result = await Effect.runPromise(inTree({}, task))
   * result // => "# Reference"
   * ```
   */
  (
    repoRoot: string,
    files: ReadonlyArray<IdiomIndexFile>
  ): Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path>
} = dual(
  2,
  (
    repoRoot: string,
    files: ReadonlyArray<IdiomIndexFile>
  ): Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, FileSystem.FileSystem | Path.Path> =>
    writeIdiomIndexDirectory(schemaIndexDirectory(repoRoot), files)
)

/**
 * Read the committed slice a lookup topic names.
 *
 * **Details**
 *
 * `repoRoot` — Absolute repository root.
 *
 * `topic` — The wire type or role topic.
 *
 * Returns the slice's Markdown text.
 *
 *
 * @category programs
 */
export const readSchemaIndexSlice: {
  /**
   * Data-last. Reporting an absent topic page.
   *
   * **Example** (Reporting an absent topic page)
   *
   * ```ts
   * import { readSchemaIndexSlice } from "./SchemaIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { SCHEMA_INDEX_DIRECTORY } from "./SchemaIdiomsRender.rules.ts"
   *
   * const file = SCHEMA_INDEX_DIRECTORY + "/wire-number.md"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const failure = yield* Effect.flip(readSchemaIndexSlice("number")(repo.root))
   *   return failure._tag
   * })
   * const result = await Effect.runPromise(inTree({ [file + ".bak"]: "# Old" }, task))
   * result // => "RepoError"
   * ```
   */
  (
    topic: SchemaIdiomsLookupTopic
  ): (repoRoot: string) => Effect.Effect<string, RepoError, FileSystem.FileSystem | Path.Path>
  /**
   * Data-first. Reading the committed topic page.
   *
   * **Example** (Reading the committed topic page)
   *
   * ```ts
   * import { readSchemaIndexSlice } from "./SchemaIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { SCHEMA_INDEX_DIRECTORY } from "./SchemaIdiomsRender.rules.ts"
   *
   * const file = SCHEMA_INDEX_DIRECTORY + "/wire-number.md"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   return yield* readSchemaIndexSlice(repo.root, "number")
   * })
   * const result = await Effect.runPromise(inTree({ [file]: "# Current" }, task))
   * result // => "# Current"
   * ```
   */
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
 * **Details**
 *
 * `file` — Path of the TypeScript file, absolute or relative to the working directory.
 *
 * Returns the message, or none when the file has no hints.
 *
 *
 * @category programs
 */
export const hintSchemaIdiomsFile = Effect.fn("SchemaIdioms.hintSchemaIdiomsFile")(function* (
  file: string
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const text = yield* repo.text(repo.resolve(file)).pipe(mapFileError(`could not read ${file}`))
  return pipe(SchemaIdiomHintInput.make({ file, text, written: O.none() }), schemaIdiomHints, renderSchemaIdiomHints)
})
