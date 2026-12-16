/**
 * The package's `generate` command: it reads the installed box-node-sdk and writes the generated models and
 * operations modules, then formats them with the repository's oxfmt.
 *
 * **Details**
 *
 * What is wrapped is the surface the package names: whole managers, and single operations of other managers. The
 * models modules keep only the declarations those operations, and the hand-written modules, reach; a run of fields
 * several models write alike is declared once, and the models are split into modules small enough to read, the first
 * holding every model the hand-written modules read. The command says how many it wrote, which managers it left out,
 * which methods it skipped for naming a stream or being deprecated, which SDK types it could only read as unknown, and
 * which models module the package's exports do not name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { generatedManagers, generatedOperations } from "./internal/boxSurface.ts"
import { $I } from "./internal/identity.ts"
import { entriesOf, modelFiles, sharedRuns } from "./internal/modelPlan.ts"
import { entryText, modelFilesText, modulesByName, preludeEntries } from "./internal/renderModels.ts"
import { operationsText } from "./internal/renderOperations.ts"
import type { GenerationState } from "./internal/sdkSchema.ts"
import { streamingSignature } from "./internal/sdkSchema.ts"
import type { ManagerMethod } from "./internal/sdkSurface.ts"
import {
  GeneratedDeclaration,
  MethodDisposition,
  declarationFiles,
  declarationOf,
  exportedName,
  flattened,
  leftOut,
  managersOf,
  methodsOf,
  modelsRead,
  reachedFrom,
  sourceFileOf
} from "./internal/sdkSurface.ts"

/**
 * The generator could not run: box-node-sdk is not installed, or oxfmt refused the generated text.
 *
 * @see {@link GenerateRefused.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class GenerateRefused extends S.TaggedError<GenerateRefused, { readonly brand: unique symbol }>(
  $I.id("GenerateRefused")
)(
  "GenerateRefused",
  {
    reason: S.String.pipe(S.annotateKey({ description: "What stopped the generator, said for the person running it." }))
  },
  { description: "The generator could not run: box-node-sdk is not installed, or oxfmt refused the generated text." }
) {}

export declare namespace GenerateRefused {
  /**
   * Encoded representation of {@link GenerateRefused}.
   *
   * @see {@link GenerateRefused} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GenerateRefused"
    readonly reason: string
  }
}

/** The folders the generator reads and the files it writes. */
interface GeneratePaths {
  readonly repositoryRoot: string
  readonly packageRoot: string
  readonly sdkRoot: string
  readonly generatedFolder: string
  readonly operationsFile: string
}

const pathsOf = Effect.fn("BoxGenerate.pathsOf")(function* (): Effect.fn.Return<
  GeneratePaths,
  GenerateRefused | PlatformError.PlatformError | PlatformError.BadArgument,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const packageRoot = yield* path.fromFileUrl(new URL("../", import.meta.url))
  const ancestors = A.map(A.range(0, 6), (depth) => path.resolve(packageRoot, ...A.replicate("..", depth)))
  const installedAt = yield* Effect.findFirst(ancestors, (folder) =>
    fs.exists(path.join(folder, "node_modules", "box-node-sdk", "lib", "client.d.ts"))
  )
  const repositoryRoot = yield* Effect.fromOption(installedAt).pipe(
    Effect.mapError(() =>
      GenerateRefused.make({ reason: "box-node-sdk is not installed above the package; run bun install" })
    )
  )
  return {
    repositoryRoot,
    packageRoot,
    sdkRoot: path.join(repositoryRoot, "node_modules", "box-node-sdk"),
    generatedFolder: path.join(packageRoot, "src", "generated"),
    operationsFile: path.join(packageRoot, "src", "generated", "BoxOperations.rules.ts")
  }
})

/** The hand-written source files of the package: everything under `src` but the generated folder. */
const handWrittenFiles = Effect.fn("BoxGenerate.handWrittenFiles")(function* (
  packageRoot: string
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const source = path.join(packageRoot, "src")
  const entries = yield* fs.readDirectory(source, { recursive: true })
  return pipe(
    entries,
    A.filter((entry) => Str.endsWith(".ts")(entry) && !Str.startsWith("generated")(entry)),
    A.map((entry) => path.join(source, entry)),
    A.sort(Order.String)
  )
})

/** The names of every exported declaration of the SDK's schemas and managers, and of those that name a stream. */
const namesOf = Effect.fn("BoxGenerate.namesOf")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<
  { readonly declared: HashSet.HashSet<string>; readonly streaming: HashSet.HashSet<string> },
  PlatformError.PlatformError,
  FileSystem.FileSystem
> {
  const sources = yield* Effect.forEach(files, sourceFileOf, { concurrency: 16 })
  const named = A.flatMap(sources, (source) =>
    A.getSomes(
      A.map(source.statements, (statement) =>
        O.map(exportedName(statement), (name) => ({ name, text: statement.getText(source) }))
      )
    )
  )
  return {
    declared: HashSet.fromIterable(
      A.map(
        A.filter(named, ({ name }) => !leftOut(name)),
        ({ name }) => name
      )
    ),
    streaming: HashSet.fromIterable(
      A.map(
        A.filter(named, ({ text }) => streamingSignature.test(text)),
        ({ name }) => name
      )
    )
  }
})

/** Whether an operation is one the package's surface asks for. */
const isAsked = (fullMethodName: string): boolean =>
  A.contains(generatedOperations, fullMethodName) ||
  A.some(generatedManagers, (managerName) => Str.startsWith(`${managerName}.`)(fullMethodName))

const listed = (names: ReadonlyArray<string>): string =>
  A.match(A.sort(names, Order.String), { onEmpty: () => "none", onNonEmpty: (sorted) => A.join(sorted, ", ") })

/** The generated models modules already written, so a run that writes fewer leaves none behind. */
const writtenModels = Effect.fn("BoxGenerate.writtenModels")(function* (
  folder: string
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const exists = yield* fs.exists(folder)
  const entries = exists ? yield* fs.readDirectory(folder) : A.empty<string>()
  return A.map(
    A.filter(entries, (entry) => Str.startsWith("BoxModels")(entry) && Str.endsWith(".schema.ts")(entry)),
    (entry) => path.join(folder, entry)
  )
})

/** The names of the methods with one disposition, among those the surface asks for. */
const namedOf = (reading: {
  readonly dispositions: ReadonlyArray<MethodDisposition>
  readonly tag: "Deprecated" | "Skipped"
}): ReadonlyArray<string> =>
  A.filter(
    A.getSomes(
      A.map(reading.dispositions, (disposition) =>
        MethodDisposition.$is(reading.tag)(disposition) ? O.some(disposition.name) : O.none<string>()
      )
    ),
    isAsked
  )

/**
 * Writes the generated modules from the installed SDK, formats them and says what it did.
 *
 * @category programs
 */
export const generate = Effect.fn("BoxGenerate.generate")(function* (): Effect.fn.Return<
  void,
  GenerateRefused | PlatformError.PlatformError | PlatformError.BadArgument,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const paths = yield* pathsOf()
  const schemaFolders = yield* Effect.forEach(
    [path.join(paths.sdkRoot, "lib", "schemas"), path.join(paths.sdkRoot, "lib", "managers")],
    declarationFiles,
    { concurrency: 1 }
  )
  const schemaFiles = A.flatten(schemaFolders)
  const names = yield* namesOf(schemaFiles)
  const state: GenerationState = {
    declarationNames: names.declared,
    nonJsonDeclarationNames: names.streaming,
    constrainedTypes: MutableHashSet.empty<string>(),
    owner: MutableRef.make(""),
    kits: MutableHashMap.empty()
  }
  const sources = yield* Effect.forEach(schemaFiles, sourceFileOf, { concurrency: 16 })
  const declared = flattened(
    A.getSomes(A.flatMap(sources, (source) => A.map(source.statements, (node) => declarationOf({ node, state }))))
  )

  const client = yield* sourceFileOf(path.join(paths.sdkRoot, "lib", "client.d.ts"))
  const allManagers = managersOf(client)
  const managers = A.filter(allManagers, (manager) =>
    A.some(
      A.appendAll(generatedManagers, generatedOperations),
      (asked) => asked === manager.managerName || Str.startsWith(`${manager.managerName}.`)(asked)
    )
  )
  const managerDispositions = yield* Effect.forEach(
    managers,
    Effect.fnUntraced(function* (manager): Effect.fn.Return<
      ReadonlyArray<MethodDisposition>,
      PlatformError.PlatformError,
      FileSystem.FileSystem
    > {
      const file = yield* sourceFileOf(path.join(paths.sdkRoot, "lib", "managers", `${manager.managerName}.d.ts`))
      return methodsOf({ manager, file, state })
    }),
    { concurrency: 1 }
  )
  const dispositions = A.flatten(managerDispositions)
  const methods = A.sort(
    A.filter(
      A.getSomes(
        A.map(dispositions, (disposition) =>
          MethodDisposition.$is("Generated")(disposition) ? O.some(disposition.method) : O.none<ManagerMethod>()
        )
      ),
      (method) => isAsked(method.fullMethodName)
    ),
    Order.mapInput(Order.String, (method: ManagerMethod) => method.fullMethodName)
  )
  const deprecated = namedOf({ dispositions, tag: "Deprecated" })
  const skipped = namedOf({ dispositions, tag: "Skipped" })
  const methodNames = A.sort(
    A.appendAll(
      A.map(methods, (method) => method.fullMethodName),
      skipped
    ),
    Order.String
  )
  const declarations = A.appendAll(
    declared,
    state.kits.pipe(
      MutableHashMap.values,
      A.fromIterable,
      A.map((kit) => GeneratedDeclaration.Kit({ name: kit.name, values: kit.values, owner: O.some(kit.owner) }))
    )
  )

  const handWritten = yield* handWrittenFiles(paths.packageRoot)
  const handWrittenSources = yield* Effect.forEach(handWritten, sourceFileOf, { concurrency: 16 })
  const handRoots = A.flatMap(handWrittenSources, modelsRead)
  const roots = A.appendAll(
    handRoots,
    A.flatMap(methods, (method) =>
      A.appendAll(
        method.success.refs,
        A.flatMap(method.parameters, (parameter) => parameter.rendered.refs)
      )
    )
  )
  const reached = reachedFrom({ declarations, roots })
  const kept = A.sort(
    A.filter(declarations, (declaration) => HashSet.has(reached, declaration.name)),
    Order.mapInput(Order.String, (declaration: { readonly name: string }) => declaration.name)
  )
  const prelude = preludeEntries(methodNames)
  const entries = sharedRuns(entriesOf({ prelude, declarations: kept, methods }))
  const files = modelFiles({
    entries,
    roots: A.appendAll(
      A.map(prelude, (entry) => entry.name),
      handRoots
    ),
    sizeOf: (entry) => entryText(entry).length
  })
  const texts = modelFilesText(files)
  const written = A.map(texts, (file) => path.join(paths.generatedFolder, `${file.name}.schema.ts`))

  yield* fs.makeDirectory(paths.generatedFolder, { recursive: true })
  const stale = yield* writtenModels(paths.generatedFolder)
  yield* Effect.forEach(stale, (file) => fs.remove(file), { concurrency: 1, discard: true })
  yield* Effect.forEach(
    texts,
    (file) => fs.writeFileString(path.join(paths.generatedFolder, `${file.name}.schema.ts`), file.text),
    { concurrency: 1, discard: true }
  )
  yield* fs.writeFileString(paths.operationsFile, operationsText({ methods, modules: modulesByName(files) }))
  const formatted = yield* spawner.exitCode(
    ChildProcess.make(
      path.join(paths.repositoryRoot, "node_modules", ".bin", "oxfmt"),
      A.appendAll(["-c", path.join(paths.repositoryRoot, ".oxfmtrc.json"), paths.operationsFile], written),
      { cwd: paths.repositoryRoot }
    )
  )
  if (formatted !== 0) {
    return yield* GenerateRefused.make({ reason: `oxfmt refused the generated modules (exit code ${formatted})` })
  }

  const manifest = yield* fs.readFileString(path.join(paths.packageRoot, "package.json"))
  const unexported = A.filter(texts, (file) => !Str.includes(`"./src/generated/${file.name}.schema.ts"`)(manifest))
  const unknownManagers = A.filter(
    generatedManagers,
    (managerName) => !A.some(allManagers, (manager) => manager.managerName === managerName)
  )
  const discovered = A.appendAll(
    A.map(methods, (method) => method.fullMethodName),
    A.appendAll(deprecated, skipped)
  )
  const unknownOperations = A.filter(generatedOperations, (operation) => !A.contains(discovered, operation))
  const constrained = state.constrainedTypes.pipe(A.fromIterable)
  yield* Console.log(
    `Wrote ${entries.length} Box models in ${files.length} modules (of ${declarations.length} declared) and ${methods.length} operations.`
  )
  yield* Console.log(
    `Wrapped ${managers.length} of ${allManagers.length} SDK managers; left out: ${listed(
      A.filter(
        A.map(allManagers, (manager) => manager.managerName),
        (name) => !A.some(managers, (manager) => manager.managerName === name)
      )
    )}.`
  )
  yield* Console.log(`Skipped for a byte or event stream: ${listed(skipped)}.`)
  yield* Console.log(`Skipped as deprecated: ${listed(deprecated)}.`)
  yield* Console.log(`Read as unknown: ${listed(constrained)}.`)
  yield* A.match(A.appendAll(unknownManagers, unknownOperations), {
    onEmpty: () => Effect.void,
    onNonEmpty: (missing) => Console.error(`The surface names what the SDK does not declare: ${listed(missing)}.`)
  })
  yield* A.match(unexported, {
    onEmpty: () => Effect.void,
    onNonEmpty: (missing) =>
      Console.error(
        `The package's exports do not name these models modules: ${listed(A.map(missing, (file) => file.name))}.`
      )
  })
})

/**
 * `generate`: writes the generated modules from the installed box-node-sdk.
 *
 * @category programs
 */
export const generateCommand = Command.make("generate", {}, () => generate()).pipe(
  Command.withDescription(
    "Write the generated modules from the installed box-node-sdk: the models and operations of the surface the package names"
  )
)
