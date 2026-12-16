/**
 * `beep effect-idioms` programs: join the installed modules with the curated
 * tables, generate, write and check the committed module index, and print one
 * slice of it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as SemVer from "effect/SemVer"

import type { RepoError } from "../../Cli.errors.ts"
import { mapFileError } from "../IdiomIndex/IdiomIndex.errors.ts"
import type { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
import type { IdiomIndexDrift } from "../IdiomIndex/IdiomIndex.schema.ts"
import { IdiomIndexDirectory } from "../IdiomIndex/IdiomIndex.schema.ts"
import { diffIdiomIndexDirectory, writeIdiomIndexDirectory } from "../IdiomIndex/IdiomIndex.task.ts"
import { EffectIdiomsError } from "./EffectIdioms.errors.ts"
import { effectModuleTableProblems } from "./EffectIdioms.rules.ts"
import type {
  EffectInstalledModule,
  EffectInstalledModules,
  EffectModuleTables,
  EffectNeed
} from "./EffectIdioms.schema.ts"
import { EffectModuleEntry, EffectModuleExclusion, EffectModuleIndex, TableProblem } from "./EffectIdioms.schema.ts"
import {
  EFFECT_MODULE_INDEX_DIRECTORY,
  needSliceFile,
  renderEffectModuleIndexFiles
} from "./EffectIdiomsRender.rules.ts"
import { EFFECT_MODULE_TABLES } from "./EffectModuleNeeds.data.ts"

type IndexServices = FileSystem.FileSystem | Path.Path
type SliceRead = Effect.Effect<string, RepoError, IndexServices>
type IndexFiles = ReadonlyArray<IdiomIndexFile>
type IndexDrift = Effect.Effect<ReadonlyArray<IdiomIndexDrift>, RepoError, IndexServices>

const moduleIndexDirectory = (repoRoot: string): IdiomIndexDirectory =>
  IdiomIndexDirectory.make({ repoRoot, directory: EFFECT_MODULE_INDEX_DIRECTORY })

const TABLES_FILE = "packages/tooling/tool/cli/src/commands/EffectIdioms/EffectModuleNeeds.data.ts"

const entryOf =
  (tables: EffectModuleTables) =>
  (module: EffectInstalledModule): O.Option<EffectModuleEntry> =>
    O.map(R.get(tables.needs, module.specifier), (needs) =>
      EffectModuleEntry.make({
        specifier: module.specifier,
        packageName: module.packageName,
        version: module.version,
        summary: module.summary,
        needs,
        overlay: R.get(tables.overlay, module.specifier)
      })
    )

const exclusionOf =
  (tables: EffectModuleTables) =>
  (module: EffectInstalledModule): O.Option<EffectModuleExclusion> =>
    O.map(R.get(tables.exclusions, module.specifier), (reason) =>
      EffectModuleExclusion.make({ specifier: module.specifier, reason })
    )

/**
 * Join the installed modules with the curated tables into the module index,
 * or fail naming every module the tables do not place exactly once.
 *
 * **Details**
 *
 * `installed` — The extracted modules, sorted by specifier.
 *
 * `tables` — The curated tables, normally {@link EFFECT_MODULE_TABLES}.
 *
 * Returns the index, keeping the installed order.
 *
 *
 * @category programs
 */
export const classifyEffectModules: {
  /**
   * Data-last. Refusing tables that name an uninstalled module.
   *
   * **Example** (Refusing tables that name an uninstalled module)
   *
   * ```ts
   * import { classifyEffectModules } from "./EffectIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import { EffectInstalledModules, EffectModuleTables } from "./EffectIdioms.schema.ts"
   * import * as SemVer from "effect/SemVer"
   *
   * const installed = EffectInstalledModules.make({ effectVersion: SemVer.make({ major: 4, minor: 0, patch: 0 }), modules: [] })
   * const tables = EffectModuleTables.make({ needs: {}, exclusions: {}, overlay: {} })
   *
   * const stale = EffectModuleTables.make({ ...tables, needs: { "effect/Old": ["text"] } })
   * const refused = classifyEffectModules(stale)(installed).pipe(Effect.flip)
   * Effect.runSync(refused)._tag // => "EffectIdiomsError"
   * ```
   */
  (
    tables: EffectModuleTables
  ): (installed: EffectInstalledModules) => Effect.Effect<EffectModuleIndex, EffectIdiomsError>
  /**
   * Data-first. Building an empty index for an empty installation.
   *
   * **Example** (Building an empty index for an empty installation)
   *
   * ```ts
   * import { classifyEffectModules } from "./EffectIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import { EffectInstalledModules, EffectModuleTables } from "./EffectIdioms.schema.ts"
   * import * as SemVer from "effect/SemVer"
   *
   * const installed = EffectInstalledModules.make({ effectVersion: SemVer.make({ major: 4, minor: 0, patch: 0 }), modules: [] })
   * const tables = EffectModuleTables.make({ needs: {}, exclusions: {}, overlay: {} })
   *
   * Effect.runSync(classifyEffectModules(installed, tables)).modules // => []
   * ```
   */
  (installed: EffectInstalledModules, tables: EffectModuleTables): Effect.Effect<EffectModuleIndex, EffectIdiomsError>
} = dual(
  2,
  (
    installed: EffectInstalledModules,
    tables: EffectModuleTables
  ): Effect.Effect<EffectModuleIndex, EffectIdiomsError> =>
    A.match(effectModuleTableProblems(installed, tables), {
      onEmpty: () =>
        Effect.succeed(
          EffectModuleIndex.make({
            effectVersion: installed.effectVersion,
            modules: A.filterMap(installed.modules, Filter.fromPredicateOption(entryOf(tables))),
            excluded: A.filterMap(installed.modules, Filter.fromPredicateOption(exclusionOf(tables)))
          })
        ),
      onNonEmpty: (problems) =>
        Effect.fail(
          EffectIdiomsError.make({
            message: A.join(
              [
                `the curated module tables do not match the modules installed with effect ${SemVer.format(installed.effectVersion)}; edit ${TABLES_FILE}:`,
                ...A.map(problems, TableProblem.tableProblemSentence)
              ],
              "\n"
            )
          })
        )
    })
)

/**
 * Extract the installed modules, classify them and render the index files.
 *
 * **Details**
 *
 * `repoRoot` — Absolute repository root.
 *
 * Returns the twenty-two need slices and the README.
 *
 *
 * @category programs
 */
export const generateEffectModuleIndexFiles = Effect.fn("EffectIdioms.generateEffectModuleIndexFiles")(function* (
  repoRoot: string
): Effect.fn.Return<IndexFiles, EffectIdiomsError | RepoError, IndexServices> {
  const { extractEffectModules } = yield* Effect.promise(() => import("./EffectIdiomsExtract.task.ts"))
  const installed = yield* extractEffectModules(repoRoot)
  const index = yield* classifyEffectModules(installed, EFFECT_MODULE_TABLES)
  return renderEffectModuleIndexFiles(index)
})

/**
 * Compare the committed module index directory against generated files.
 *
 * **Details**
 *
 * `self` — Absolute repository root.
 *
 * `files` — The files the installed packages generate.
 *
 * Returns every drift, sorted by file name; empty when the directory is current.
 *
 *
 * @category programs
 */
export const diffEffectModuleIndexFiles: {
  /**
   * Data-last. Recognizing a changed index page.
   *
   * **Example** (Recognizing a changed index page)
   *
   * ```ts
   * import { diffEffectModuleIndexFiles } from "./EffectIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as R from "effect/Record"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
   * import { EFFECT_MODULE_INDEX_DIRECTORY } from "./EffectIdiomsRender.rules.ts"
   *
   * const folder = EFFECT_MODULE_INDEX_DIRECTORY
   * const page = IdiomIndexFile.make({ file: "resilience.md", entries: 1, content: "# Reference" })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const drift = yield* diffEffectModuleIndexFiles([page])(repo.root)
   *   return drift[0]?.change
   * })
   * const result = await Effect.runPromise(inTree(R.singleton(folder + "/" + page.file, "# Older"), task))
   * result // => "Changed"
   * ```
   */
  (files: IndexFiles): (self: string) => IndexDrift
  /**
   * Data-first. Reporting a missing generated page.
   *
   * **Example** (Reporting a missing generated page)
   *
   * ```ts
   * import { diffEffectModuleIndexFiles } from "./EffectIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as R from "effect/Record"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
   * import { EFFECT_MODULE_INDEX_DIRECTORY } from "./EffectIdiomsRender.rules.ts"
   *
   * const folder = EFFECT_MODULE_INDEX_DIRECTORY
   * const page = IdiomIndexFile.make({ file: "resilience.md", entries: 1, content: "# Reference" })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const drift = yield* diffEffectModuleIndexFiles(repo.root, [page])
   *   return drift[0]?.change
   * })
   * const result = await Effect.runPromise(inTree(R.singleton(folder + "/notes.txt", "kept"), task))
   * result // => "Missing"
   * ```
   */
  (self: string, files: IndexFiles): IndexDrift
} = dual(2, (self: string, files: IndexFiles): IndexDrift => diffIdiomIndexDirectory(moduleIndexDirectory(self), files))

/**
 * Write the generated files into the module index directory and delete
 * committed Markdown files nothing generates.
 *
 * **Details**
 *
 * `self` — Absolute repository root.
 *
 * `files` — The files to write.
 *
 * Returns the drift that was repaired.
 *
 *
 * @category programs
 */
export const writeEffectModuleIndexFiles: {
  /**
   * Data-last. Leaving an up-to-date index alone.
   *
   * **Example** (Leaving an up-to-date index alone)
   *
   * ```ts
   * import { writeEffectModuleIndexFiles } from "./EffectIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as R from "effect/Record"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
   * import { EFFECT_MODULE_INDEX_DIRECTORY } from "./EffectIdiomsRender.rules.ts"
   *
   * const folder = EFFECT_MODULE_INDEX_DIRECTORY
   * const page = IdiomIndexFile.make({ file: "resilience.md", entries: 1, content: "# Reference" })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   return yield* writeEffectModuleIndexFiles([page])(repo.root)
   * })
   * const result = await Effect.runPromise(inTree(R.singleton(folder + "/" + page.file, page.content), task))
   * result // => []
   * ```
   */
  (files: IndexFiles): (self: string) => IndexDrift
  /**
   * Data-first. Writing a missing index page.
   *
   * **Example** (Writing a missing index page)
   *
   * ```ts
   * import { writeEffectModuleIndexFiles } from "./EffectIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { IdiomIndexFile } from "../IdiomIndex/IdiomIndex.schema.ts"
   * import { EFFECT_MODULE_INDEX_DIRECTORY } from "./EffectIdiomsRender.rules.ts"
   *
   * const folder = EFFECT_MODULE_INDEX_DIRECTORY
   * const page = IdiomIndexFile.make({ file: "resilience.md", entries: 1, content: "# Reference" })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   yield* writeEffectModuleIndexFiles(repo.root, [page])
   *   return yield* repo.text(repo.join(repo.root, folder, page.file))
   * })
   * const result = await Effect.runPromise(inTree({}, task))
   * result // => "# Reference"
   * ```
   */
  (self: string, files: IndexFiles): IndexDrift
} = dual(2, (self: string, files: IndexFiles): IndexDrift =>
  writeIdiomIndexDirectory(moduleIndexDirectory(self), files)
)

/**
 * Read the committed slice of one need.
 *
 * **Details**
 *
 * `self` — Absolute repository root.
 *
 * `need` — The need whose slice to read.
 *
 * Returns the slice's Markdown text.
 *
 *
 * @category programs
 */
export const readEffectModuleIndexSlice: {
  /**
   * Data-last. Reporting an absent topic page.
   *
   * **Example** (Reporting an absent topic page)
   *
   * ```ts
   * import { readEffectModuleIndexSlice } from "./EffectIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as R from "effect/Record"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { EFFECT_MODULE_INDEX_DIRECTORY } from "./EffectIdiomsRender.rules.ts"
   *
   * const file = EFFECT_MODULE_INDEX_DIRECTORY + "/resilience.md"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const failure = yield* Effect.flip(readEffectModuleIndexSlice("resilience")(repo.root))
   *   return failure._tag
   * })
   * const result = await Effect.runPromise(inTree(R.singleton(file + ".bak", "# Old"), task))
   * result // => "RepoError"
   * ```
   */
  (need: EffectNeed): (self: string) => SliceRead
  /**
   * Data-first. Reading the committed topic page.
   *
   * **Example** (Reading the committed topic page)
   *
   * ```ts
   * import { readEffectModuleIndexSlice } from "./EffectIdioms.task.ts"
   * import * as Effect from "effect/Effect"
   * import * as R from "effect/Record"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { EFFECT_MODULE_INDEX_DIRECTORY } from "./EffectIdiomsRender.rules.ts"
   *
   * const file = EFFECT_MODULE_INDEX_DIRECTORY + "/resilience.md"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   return yield* readEffectModuleIndexSlice(repo.root, "resilience")
   * })
   * const result = await Effect.runPromise(inTree(R.singleton(file, "# Current"), task))
   * result // => "# Current"
   * ```
   */
  (self: string, need: EffectNeed): SliceRead
} = dual(
  2,
  Effect.fn("EffectIdioms.readEffectModuleIndexSlice")(function* (
    self: string,
    need: EffectNeed
  ): Effect.fn.Return<string, RepoError, IndexServices> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const file = needSliceFile(need)
    return yield* fs
      .readFileString(path.join(self, EFFECT_MODULE_INDEX_DIRECTORY, file))
      .pipe(
        mapFileError(
          `could not read ${EFFECT_MODULE_INDEX_DIRECTORY}/${file}; run bun run beep effect-idioms index --write`
        )
      )
  })
)
