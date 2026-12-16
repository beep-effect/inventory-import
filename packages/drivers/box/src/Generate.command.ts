/**
 * The package's `generate` command: it reads the installed box-node-sdk and writes the generated models and
 * operations modules under `src/generated`, then formats them with the repository's oxfmt.
 *
 * **Details**
 *
 * What is wrapped is the surface the package names: whole managers, and single operations of other managers. The
 * models module keeps only the declarations those operations, and the hand-written modules, reach. The command says
 * how many it wrote, which managers it left out, which methods it skipped for naming a stream or being deprecated,
 * and which SDK types it could only read as unknown.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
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
import { modelsText } from "./internal/renderModels.ts"
import { operationsText } from "./internal/renderOperations.ts"
import { type GenerationState, streamingSignature } from "./internal/sdkSchema.ts"
import {
  declarationFiles,
  declarationOf,
  exportedName,
  flattened,
  leftOut,
  managersOf,
  type ManagerMethod,
  MethodDisposition,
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
   * @category errors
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
  readonly modelsFile: string
  readonly operationsFile: string
}

const pathsOf = Effect.fn("BoxGenerate.pathsOf")(function* (): Effect.fn.Return<
  GeneratePaths,
  GenerateRefused | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const packageRoot = yield* path.fromFileUrl(new URL("../", import.meta.url))
  const ancestors = A.map(A.range(0, 6), (depth) => path.resolve(packageRoot, ...A.replicate("..", depth)))
  const installedAt = yield* Effect.findFirst(ancestors, (folder) =>
    fs.exists(path.join(folder, "node_modules", "box-node-sdk", "lib", "client.d.ts"))
  )
  const repositoryRoot = yield* O.match(installedAt, {
    onNone: () =>
      Effect.fail(GenerateRefused.make({ reason: "box-node-sdk is not installed above the package; run bun install" })),
    onSome: Effect.succeed
  })
  return {
    repositoryRoot,
    packageRoot,
    sdkRoot: path.join(repositoryRoot, "node_modules", "box-node-sdk"),
    modelsFile: path.join(packageRoot, "src", "generated", "BoxModels.schema.ts"),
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

/** Writes the generated modules from the installed SDK, formats them and says what it did. */
export const generate = Effect.fn("BoxGenerate.generate")(function* (): Effect.fn.Return<
  void,
  GenerateRefused | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const paths = yield* pathsOf()
  const schemaFiles = A.flatten(
    yield* Effect.forEach(
      [path.join(paths.sdkRoot, "lib", "schemas"), path.join(paths.sdkRoot, "lib", "managers")],
      declarationFiles
    )
  )
  const names = yield* namesOf(schemaFiles)
  const state: GenerationState = {
    declarationNames: names.declared,
    nonJsonDeclarationNames: names.streaming,
    constrainedTypes: MutableHashSet.empty<string>()
  }
  const sources = yield* Effect.forEach(schemaFiles, sourceFileOf, { concurrency: 16 })
  const declarations = flattened(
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
  const dispositions = A.flatten(
    yield* Effect.forEach(
      managers,
      Effect.fnUntraced(function* (manager): Effect.fn.Return<
        ReadonlyArray<MethodDisposition>,
        PlatformError.PlatformError,
        FileSystem.FileSystem
      > {
        const file = yield* sourceFileOf(path.join(paths.sdkRoot, "lib", "managers", `${manager.managerName}.d.ts`))
        return methodsOf({ manager, file, state })
      }),
      { concurrency: 16 }
    )
  )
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
  const namedOf = (tag: "Deprecated" | "Skipped"): ReadonlyArray<string> =>
    A.filter(
      A.getSomes(
        A.map(dispositions, (disposition) => (disposition._tag === tag ? O.some(disposition.name) : O.none<string>()))
      ),
      isAsked
    )
  const deprecated = namedOf("Deprecated")
  const skipped = namedOf("Skipped")
  const methodNames = A.sort(
    A.appendAll(
      A.map(methods, (method) => method.fullMethodName),
      skipped
    ),
    Order.String
  )

  const handWritten = yield* handWrittenFiles(paths.packageRoot)
  const handWrittenSources = yield* Effect.forEach(handWritten, sourceFileOf, { concurrency: 16 })
  const roots = A.appendAll(
    A.flatMap(handWrittenSources, modelsRead),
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

  yield* fs.makeDirectory(path.dirname(paths.modelsFile), { recursive: true })
  yield* fs.writeFileString(paths.modelsFile, modelsText({ declarations: kept, methods, methodNames }))
  yield* fs.writeFileString(paths.operationsFile, operationsText(methods))
  const formatted = yield* spawner.exitCode(
    ChildProcess.make(
      path.join(paths.repositoryRoot, "node_modules", ".bin", "oxfmt"),
      ["-c", path.join(paths.repositoryRoot, ".oxfmtrc.json"), paths.modelsFile, paths.operationsFile],
      { cwd: paths.repositoryRoot }
    )
  )
  if (formatted !== 0) {
    return yield* GenerateRefused.make({ reason: `oxfmt refused the generated modules (exit code ${formatted})` })
  }

  const unknownManagers = A.filter(
    generatedManagers,
    (managerName) => !A.some(allManagers, (manager) => manager.managerName === managerName)
  )
  const discovered = A.appendAll(
    A.map(methods, (method) => method.fullMethodName),
    A.appendAll(deprecated, skipped)
  )
  const unknownOperations = A.filter(generatedOperations, (operation) => !A.contains(discovered, operation))
  yield* Console.log(
    `Wrote ${kept.length} Box models (of ${declarations.length} declared) and ${methods.length} operations.`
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
  yield* Console.log(`Read as unknown: ${listed(A.fromIterable(state.constrainedTypes))}.`)
  yield* A.match(A.appendAll(unknownManagers, unknownOperations), {
    onEmpty: () => Effect.void,
    onNonEmpty: (names) => Console.error(`The surface names what the SDK does not declare: ${listed(names)}.`)
  })
})

/**
 * `generate`: writes the generated modules from the installed box-node-sdk.
 *
 * @category programs
 */
export const generateCommand = Command.make("generate", {}, () => generate()).pipe(
  Command.withDescription(
    "Write src/generated from the installed box-node-sdk: the models and operations of the surface the package names"
  )
)
