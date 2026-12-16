/**
 * Checks a written export from a disposable TypeScript consumer. The compiler reads the package and its
 * dependencies from disk and sees the consumer and the private sibling only through its host.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Project, ts } from "ts-morph"

import { UnknownValue } from "@beep/schema/Wire"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { packageNameOf } from "../../Specifier.schema.ts"
import { WorkspaceKind, allowed, closedTo, kindOf } from "../Laws/Boundaries.check.ts"

interface VerificationInput {
  readonly root: string
  readonly directory: string
  readonly source: string
  readonly specifier: string
}

const app = WorkspaceKind.cases.App.make({})

const consumerOptions = (root: string): ts.CompilerOptions => ({
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  target: ts.ScriptTarget.ESNext,
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  exactOptionalPropertyTypes: true,
  skipLibCheck: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  types: ts.sys.fileExists(`${root}/node_modules/@types/node/package.json`) ? ["node"] : []
})

const linkedPath =
  (input: { readonly link: string; readonly packageDir: string }) =>
  (file: string): string =>
    file === input.link
      ? input.packageDir
      : Str.startsWith(`${input.link}/`)(file)
        ? `${input.packageDir}${Str.slice(input.link.length)(file)}`
        : file

/**
 * Resolve ESM specifiers from a virtual consumer linked to the current workspace.
 * This only reads the compiler's filesystem and package metadata.
 *
 * @category getters
 */
export const consumerResolver = (input: {
  readonly root: string
  readonly packageDir: string
  readonly packageName: string
}): ((specifier: string) => string | undefined) => {
  const appDir = `${input.root}/apps/.beep-public-module-consumer`
  const consumer = `${appDir}/src/server/consumer.mts`
  const link = `${appDir}/node_modules/${input.packageName}`
  const physical = linkedPath({ link, packageDir: input.packageDir })
  const options = consumerOptions(input.root)
  const host: ts.ModuleResolutionHost = {
    fileExists: (file) => ts.sys.fileExists(physical(file)),
    readFile: (file) => ts.sys.readFile(physical(file)),
    directoryExists: (dir) =>
      Str.startsWith(`${dir}/`)(link) || Str.startsWith(`${dir}/`)(consumer) || ts.sys.directoryExists(physical(dir)),
    realpath: (file) => ts.sys.realpath?.(physical(file)) ?? physical(file)
  }
  const cache = ts.createModuleResolutionCache(input.root, (file) => file, options)
  return (specifier) =>
    ts.resolveModuleName(specifier, consumer, options, host, cache, undefined, ts.ModuleKind.ESNext).resolvedModule
      ?.resolvedFileName
}

const checkConsumer = (input: {
  readonly root: string
  readonly packageDir: string
  readonly source: string
  readonly packageName: string
  readonly specifier: string
  readonly specifierText: string
  readonly consumerManifest: string
}): string | undefined => {
  // A server app may compose context layers, including host modules. Place its dependency next to the
  // probe as a virtual workspace link. Keep the provider's real path for its own dependency resolution.
  const appDir = `${input.root}/apps/.beep-public-module-consumer`
  const consumer = `${appDir}/src/server/consumer.mts`
  const installed = `${appDir}/node_modules/${input.packageName}`
  const expected = `${input.packageDir}/${input.source}`
  const privateEntry = Str.replace(/\.tsx?$/, ".beep-private-probe")(input.source)
  const privateFile = `${input.packageDir}/${privateEntry}.ts`
  const virtualFiles: R.ReadonlyRecord<string, string> = {
    [`${appDir}/package.json`]: input.consumerManifest,
    [consumer]: `import * as PublicModule from ${input.specifierText}\nexport const usage: typeof PublicModule = PublicModule\n`,
    [privateFile]: "export const privateProbe = true\n"
  }
  const physicalPath = linkedPath({ link: installed, packageDir: input.packageDir })
  const options = consumerOptions(input.root)
  const host = ts.createCompilerHost(options, true)
  const originalSourceFile = host.getSourceFile
  // The TS API in ts-morph ships its standard libraries in the in-memory project.
  const bundled = new Project({ useInMemoryFileSystem: true })
  const libraryDir = "/node_modules/typescript/lib"
  const isLibrary = Str.startsWith(`${libraryDir}/`)
  host.getCurrentDirectory = () => input.root
  host.getDefaultLibLocation = () => libraryDir
  host.getDefaultLibFileName = (options) => `${libraryDir}/${ts.getDefaultLibFileName(options)}`
  host.fileExists = (file) => R.has(virtualFiles, physicalPath(file)) || ts.sys.fileExists(physicalPath(file))
  host.readFile = (file) =>
    R.get(virtualFiles, physicalPath(file)).pipe(O.getOrElse(() => ts.sys.readFile(physicalPath(file))))
  host.directoryExists = (dir) =>
    Str.startsWith(`${dir}/`)(consumer) ||
    Str.startsWith(`${dir}/`)(installed) ||
    Str.startsWith(`${physicalPath(dir)}/`)(privateFile) ||
    ts.sys.directoryExists(physicalPath(dir))
  host.realpath = (file) => {
    const path = physicalPath(file)
    return R.has(virtualFiles, path) ? path : (ts.sys.realpath?.(path) ?? path)
  }
  host.getSourceFile = (file, language, onError, fresh) =>
    (isLibrary(file)
      ? O.map(O.fromUndefinedOr(bundled.addSourceFileAtPathIfExists(file)), (source) => source.getFullText())
      : R.get(virtualFiles, physicalPath(file))
    ).pipe(
      O.map((text) => ts.createSourceFile(file, text, language, true)),
      O.getOrElse(() => originalSourceFile(physicalPath(file), language, onError, fresh))
    )

  const resolve = (specifier: string) =>
    ts.resolveModuleName(specifier, consumer, options, host, undefined, undefined, ts.ModuleKind.ESNext).resolvedModule
  const reached = resolve(input.specifier)
  if (reached === undefined) {
    return `the consumer could not resolve ${input.specifier}. Check that exports opens ${input.source}`
  }
  if (reached.resolvedFileName !== expected) {
    return `the consumer resolved ${input.specifier} to ${reached.resolvedFileName}. Make its export resolve to ${input.source}`
  }

  const privateImports = [
    `${input.packageName}/${Str.slice(4)(privateEntry)}`,
    `${input.packageName}/${Str.slice(4)(privateEntry)}.ts`,
    `${input.packageName}/${privateEntry}`,
    `${input.packageName}/${privateEntry}.ts`
  ]
  const open = A.findFirst(privateImports, (specifier) => resolve(specifier) !== undefined)
  if (O.isSome(open)) {
    return `the consumer resolved private sibling ${open.value}. Narrow the package exports to keep that path private`
  }

  const program = ts.createProgram([consumer], options, host)
  const diagnostics = ts.getPreEmitDiagnostics(program)
  if (A.isReadonlyArrayNonEmpty(diagnostics)) {
    return `the consumer could not type-check ${input.specifier}\n${ts.formatDiagnostics(diagnostics, host)}`
  }
  return undefined
}

/**
 * Verify the written public specifier resolves to the requested source and type-checks from a permitted
 * server app consumer. Also require the package to deny imports of a virtual private sibling.
 *
 * @category programs
 */
export const verifyPublicModule = Effect.fn("CreatePackage.verifyPublicModule")(function* (
  input: VerificationInput
): Effect.fn.Return<void, Error> {
  const { root, directory, source, specifier } = input
  const packageDir = ts.sys.resolvePath(`${root}/${directory}`)
  const manifestPath = `${packageDir}/package.json`
  const refuse = (message: string) => RepoError.make({ path: `${directory}/${source}`, message, root })
  const read = yield* Effect.try({
    try: () => ts.sys.readFile(manifestPath),
    catch: () => refuse("could not read the written package.json for consumer verification")
  })
  if (read === undefined) return yield* refuse("write the package.json before verifying the import")
  const manifest = yield* Manifest.FromJson.decodeEffect(read).pipe(
    Effect.mapError((error) => refuse(`could not read the written package.json\n${error.message}`))
  )
  const packageName = packageNameOf(specifier)
  if (O.isNone(packageName) || !O.contains(manifest.name, packageName.value)) {
    return yield* refuse(`${specifier} must name the package declared in ${directory}/package.json`)
  }

  const provider = Result.getSuccess(kindOf({ dir: packageDir, manifest }))
  if (
    !O.exists(
      provider,
      (kind) =>
        allowed(app)(kind) &&
        (!WorkspaceKind.guards.Context(kind) || O.isNone(closedTo({ from: "app", target: source })))
    )
  ) {
    return yield* refuse(`${specifier} has no permitted server app consumer under the workspace boundary rules`)
  }

  const encode = UnknownValue.FromJson.encodeEffect
  const specifierText = yield* encode(specifier).pipe(Effect.mapError(() => refuse("could not encode the import")))
  const consumerManifest = yield* encode({ type: "module", dependencies: { [packageName.value]: "workspace:*" } }).pipe(
    Effect.mapError(() => refuse("could not encode the consumer's dependency declaration"))
  )
  const failure = yield* Effect.try({
    try: () =>
      checkConsumer({
        root: ts.sys.resolvePath(root),
        packageDir,
        source,
        packageName: packageName.value,
        specifier,
        specifierText,
        consumerManifest
      }),
    catch: (cause) => refuse(`could not verify ${specifier}${P.isError(cause) ? `\n${cause.message}` : ""}`)
  })
  if (failure !== undefined) return yield* refuse(failure)
})
