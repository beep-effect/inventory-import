/**
 * The extractor of the documentation model: the packages of `packages/` and `apps/` read from their syntax trees into
 * one model, a record for each module and each export, every link resolved to a record. `bun run beep docs model`
 * asks this service for the model; the reading of one file is `DocSource.rules.ts`'s, of one block
 * `DocBlock.rules.ts`'s, and the resolving of links `DocLinks.rules.ts`'s.
 *
 * **Details**
 *
 * A package is a folder with a `package.json` and a `tsconfig.json`; its files are those git would commit under its
 * `src/` that end `.ts` or `.tsx` (not `.d.ts`), less a nested package's and the kit's hashed files. Each is read in
 * the program of its package's `tsconfig.json`, or of the first project it references whose program holds it, with
 * ts-morph's TypeScript, and the module it documents is never imported. The records are made per file, then joined:
 * a second record of an id is left out, the collision flags are counted, and each link is resolved against every
 * record of the model. The model is decoded against its schema before it is handed back, so a model that breaks a
 * rule of the schema is never written.
 *
 * Effect's model comes from one program over the whole repository; here each package is its own program, so a name
 * a package imports from another resolves to that package's source declaration only when its project maps the import
 * there. The site's model reads the packages with the same compiler options in one program. A module record holds the
 * file, its hash, its kind, its block and its findings.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Project, ts } from "ts-morph"

import type { DocApi, DocDiagnostic, DocLink, DocSeeTag, DocSignatures } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution, DocModel } from "@beep/doc-model/DocModel.schema"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { collectReleased } from "../../internal/memory.ts"
import { encodedTestFile } from "../Laws/Encoded.check.ts"
import { hashedKitFiles } from "../Laws/internal/kit.ts"
import { listPresentFiles } from "../Laws/internal/listed.ts"
import { kindOfFile } from "./DocFacets.rules.ts"
import { isInstalledDeclaration, parseInstalled } from "./DocInstalled.rules.ts"
import { linkResolver } from "./DocLinks.rules.ts"
import type { FingerprintSource, ModuleParts, SourceContext } from "./DocSource.rules.ts"
import { moduleOf, readSource } from "./DocSource.rules.ts"
import { isWrittenExample } from "./Examples.rules.ts"

/**
 * One package the documentation extractor reads
 *
 * **Details**
 *
 * One package the extractor reads: its folder from the root, its name, its `exports` and its own source files.
 *
 * @see {@link DocPackage.Encoded} for fields such as `dir` and `name`
 * @category models
 */
export class DocPackage extends S.Opaque<DocPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.NonEmptyString.pipe(S.annotateKey({ description: "The package's folder, from the repository's root" })),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The package's name, its folder when it has none" })),
    exports: S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description: "The package's exports map" })),
    files: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Its own source files under src/, from the root, in order" })
    )
  }).pipe($I.annotate("DocPackage", { description: "One package the documentation extractor reads" }))
) {}

export declare namespace DocPackage {
  /**
   * The encoded form accepted by the `DocPackage` schema.
   *
   * @see {@link DocPackage} for the schema that checks fields such as `dir` and `name`
   * @category models
   */
  export interface Encoded {
    readonly dir: string
    readonly name: string
    readonly exports: { readonly [key: string]: unknown }
    readonly files: ReadonlyArray<string>
  }
}

interface PreparedWorkspace {
  readonly inputHash: string
  readonly extract: (generatedAt: O.Option<DateTime.Utc>) => Effect.Effect<DocModel, RepoError>
}

/** One package's compiler fingerprint and its lazy reader from the same compiler session. */
interface PreparedDocPackage {
  readonly pkg: DocPackage
  readonly inputHash: string
  readonly extract: (generatedAt: O.Option<DateTime.Utc>) => Effect.Effect<DocModel, RepoError>
}

/**
 * The documentation model's extractor.
 *
 * @category services
 */
export interface DocExtractorShape {
  /** Every package the extractor can read, in the order of their folders. */
  readonly packages: Effect.Effect<ReadonlyArray<DocPackage>, RepoError>
  /** Reads the source pairs for each documented export of one package. */
  readonly fingerprintSources: (pkg: DocPackage) => Effect.Effect<ReadonlyArray<FingerprintSource>, RepoError>
  /** Hashes the workspace files and configs that any package's model could read. */
  readonly workspaceHash: (workspace: ReadonlyArray<DocPackage>) => Effect.Effect<string, RepoError>
  /** Hashes the workspace fingerprint and the files the packages' compiler programs actually read. */
  readonly inputHash: (input: {
    readonly packages: ReadonlyArray<DocPackage>
    readonly workspaceHash: string
  }) => Effect.Effect<string, RepoError>
  /** Computes the site fingerprint and keeps its programs for a cache miss. */
  readonly prepareWorkspace: (input: {
    readonly packages: ReadonlyArray<DocPackage>
    readonly workspaceHash: string
  }) => Effect.Effect<PreparedWorkspace, RepoError>
  /** Prepares a single package using one compiler session for the hash and the reader. */
  readonly preparePackage: (input: {
    readonly package: DocPackage
    readonly workspaceHash: string
  }) => Effect.Effect<PreparedDocPackage, RepoError>
  /**
   * The model of these packages, decoded against its schema, stamped with the time given, or the clock's when none
   * is: a model of unchanged inputs keeps the time it was first taken, so writing it again writes the same bytes.
   */
  readonly model: (input: {
    readonly packages: ReadonlyArray<DocPackage>
    readonly generatedAt: O.Option<DateTime.Utc>
    readonly inputHash?: string
  }) => Effect.Effect<DocModel, RepoError>
  /**
   * The reading for the documentation site: the modules the packages export and no other, with every signature
   * printed and without what only the laws read. A link to a file it leaves out is unresolved, never tied to a
   * record that shares the name. `packages` are all the workspace's, so the reading knows which files it leaves out.
   */
  readonly published: Pick<DocExtractorShape, "prepareWorkspace">
  /**
   * The same reading for the documentation laws. Its models print a dual's overloads and leave every other signature
   * out, and its hashes differ, so one is never taken for a model that prints them all.
   */
  readonly laws: Pick<DocExtractorShape, "inputHash" | "model"> & {
    /**
     * Hashes and reads each package in one shared compiler session, handing its input hash and a lazy reader of its
     * decoded model to the caller so unchanged models on disk skip extraction.
     */
    readonly preparePackages: (input: {
      readonly packages: ReadonlyArray<DocPackage>
      readonly workspaceHash: string
      readonly onPackage: (prepared: PreparedDocPackage) => Effect.Effect<void, RepoError>
    }) => Effect.Effect<void, RepoError>
  }
}

/**
 * The documentation model's extractor.
 *
 * @category services
 */
export class DocExtractor extends Context.Service<DocExtractor, DocExtractorShape>()($I.id("DocExtractor")) {}

// What the service was asked, with the signatures its answer prints. The whole reading and the laws' share one path.
type Asked<Name extends "inputHash" | "prepareWorkspace" | "model"> = Parameters<DocExtractorShape[Name]>[0] & {
  readonly signatures: DocSignatures
  /** The workspace's files a reading for the site leaves out; every other reading leaves none out. */
  readonly unread?: HashSet.HashSet<string>
}

/** The model's version of the inputs' hash: raised with the model's version. */
const hashVersion = "docs-model/8"

/** The name the inputs' hash gives a library file the compiler supplies, in place of the folder it says it is in. */
const typescriptLibrary = "<typescript-lib>/"

/** Whether a path from the root leaves it: a file of an enclosing folder, or on another disk. */
const isOutside = (path: string): boolean => Str.startsWith("../")(path) || Str.startsWith("/")(path)

const isOwnSource = (file: string): boolean =>
  (Str.endsWith(".ts")(file) || Str.endsWith(".tsx")(file)) && !Str.endsWith(".d.ts")(file)

/**
 * Reads fingerprints from a historical file under its current package and source path. A standalone compiler program
 * resolves local bindings while keeping other files out of the historical snapshot.
 *
 * @category converting
 */
export const historicalFingerprints = (input: {
  readonly pkg: DocPackage
  readonly root: string
  readonly file: string
  readonly text: string
}): ReadonlyArray<FingerprintSource> => {
  const { pkg, root, file, text } = input
  const fileName = `${root}/${file}`
  const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true)
  const options: ts.CompilerOptions = {
    noLib: true,
    noResolve: true,
    target: ts.ScriptTarget.Latest,
    jsx: ts.JsxEmit.Preserve
  }
  const host = ts.createCompilerHost(options, true)
  host.getCurrentDirectory = () => root
  host.fileExists = (requested) => requested === fileName
  host.readFile = (requested) => (requested === fileName ? text : undefined)
  host.getSourceFile = (requested) => (requested === fileName ? sourceFile : undefined)
  const program = ts.createProgram([fileName], options, host)
  const named = moduleOf({
    packageName: pkg.name,
    exports: pkg.exports,
    underSrc: Str.slice(`${pkg.dir}/src/`.length)(file)
  })
  return readSource({
    sourceFile,
    signatures: "Overloads",
    captureFingerprints: true,
    context: { root, file, moduleName: named.moduleName, exported: named.exported, checker: program.getTypeChecker() }
  }).fingerprintSources
}

/** The module a package's file is, by the package's name and exports. */
const moduleIn =
  (pkg: DocPackage) =>
  (file: string): ReturnType<typeof moduleOf> =>
    moduleOf({ packageName: pkg.name, exports: pkg.exports, underSrc: Str.slice(`${pkg.dir}/src/`.length)(file) })

/**
 * The packages that export a module, each with the files it exports and no other: what the documentation site shows.
 *
 * @category getters
 */
export const publishedOf = (packages: ReadonlyArray<DocPackage>): ReadonlyArray<DocPackage> =>
  A.filter(
    A.map(packages, (pkg) =>
      DocPackage.make(Struct.assign(pkg, { files: A.filter(pkg.files, (file) => moduleIn(pkg)(file).exported) }))
    ),
    (pkg) => A.isReadonlyArrayNonEmpty(pkg.files)
  )

const byDir: Order.Order<DocPackage> = Order.mapInput(Order.String, (pkg: DocPackage) => pkg.dir)

// One file read: its module record's parts and its records, each link still unresolved.
interface ReadModule {
  readonly file: string
  readonly moduleName: string
  readonly packageName: string
  readonly public: boolean
  readonly hash: string
  readonly parts: ModuleParts
  readonly apis: ReadonlyArray<DocApi.Encoded>
  readonly fingerprintSources: ReadonlyArray<FingerprintSource>
  readonly diagnostics: ReadonlyArray<DocDiagnostic.Encoded>
}

// The parts of a module whose file no program holds: its kind, and no block read.
const unreadModule = (file: string): ModuleParts => ({
  kind: O.getOrNull(kindOfFile(file)),
  description: { lead: null, whenToUse: null, details: null, gotchas: null },
  examples: [],
  tags: { category: null, deprecated: null, default: null },
  see: [],
  links: []
})

const existingConfig =
  (seen: HashSet.HashSet<string>) =>
  (config: string): boolean =>
    !HashSet.has(seen, config) && ts.sys.fileExists(config)

// TypeScript config references are relative to the config that names them.
const referencedConfig =
  (config: string) =>
  (reference: unknown): O.Option<string> =>
    O.map(S.decodeUnknownOption(S.Struct({ path: S.String }))(reference), ({ path }) => {
      const target = ts.sys.resolvePath(`${Str.replace(/\/[^/]*$/, "")(config)}/${path}`)
      return Str.endsWith(".json")(target) ? target : `${target}/tsconfig.json`
    })

// A config and every config it references, depth first, each once: the programs a package's file may be in.
const configsOf = (first: string): ReadonlyArray<string> => {
  let seen = HashSet.empty<string>()
  const visit = function* (config: string): Iterable<string> {
    if (!existingConfig(seen)(config)) return
    seen = HashSet.add(seen, config)
    yield config
    const read = ts.readConfigFile(config, ts.sys.readFile)
    const references: unknown = read.config?.references
    for (const reference of A.isArray(references) ? references : []) {
      const target = referencedConfig(config)(reference)
      if (O.isSome(target)) yield* visit(target.value)
    }
  }
  return A.fromIterable(visit(first))
}

const extendedConfig =
  (config: string) =>
  (path: string): O.Option<string> => {
    if (!/^[./]/.test(path)) return O.none()
    const resolved = ts.sys.resolvePath(
      Str.startsWith("/")(path) ? path : `${Str.replace(/\/[^/]*$/, "")(config)}/${path}`
    )
    return O.some(Str.endsWith(".json")(resolved) ? resolved : `${resolved}.json`)
  }

// The configs a config extends, nearest first, each once: those written as a path (a package's config is in the
// lockfile's keeping).
const extendedOf = (first: string): ReadonlyArray<string> => {
  let seen = HashSet.empty<string>()
  const visit = function* (config: string): Iterable<string> {
    const read = ts.readConfigFile(config, ts.sys.readFile)
    const written: unknown = read.config?.extends
    const named = A.filter(A.isArray(written) ? written : [written], P.isString)
    for (const path of named) {
      const target = O.filter(extendedConfig(config)(path), existingConfig(seen))
      if (O.isNone(target)) continue
      seen = HashSet.add(seen, target.value)
      yield target.value
      yield* visit(target.value)
    }
  }
  return A.fromIterable(visit(first))
}

const bundledLibraryDir = "/node_modules/typescript/lib"
const isBundledLibraryPath = (filePath: string): boolean => Str.startsWith(`${bundledLibraryDir}/`)(filePath)

interface CompiledConfig {
  readonly config: string
  readonly program: ts.Program
  readonly inputs: MutableHashMap.MutableHashMap<string, string>
}

/** The site reader owns the only index of compiled programs. The other maps hold paths and indices. */
interface WorkspacePrograms {
  readonly programs: MutableHashMap.MutableHashMap<string, CompiledConfig>
  readonly configs: ReadonlyArray<ReadonlyArray<string>>
  readonly last: MutableHashMap.MutableHashMap<string, number>
}

interface SessionFs {
  readonly readText: (filePath: string) => O.Option<string>
  readonly fileExists: (filePath: string) => boolean
  readonly dirExists: (dirPath: string) => boolean
  readonly realpath: (filePath: string) => string
}

interface CompilerSession {
  readonly releaseFiles: () => void
  readonly root: string
  readonly registry: ts.DocumentRegistry
  readonly fs: SessionFs
  readonly parsedSources: MutableHashMap.MutableHashMap<string, ts.SourceFile>
  readonly pathHashes: MutableHashMap.MutableHashMap<string, string>
  readonly resolutions: MutableHashMap.MutableHashMap<string, ts.ModuleResolutionCache>
}

const cachedLookup = <V>(input: {
  readonly cache: MutableHashMap.MutableHashMap<string, V>
  readonly key: string
  readonly compute: () => V
}): V =>
  MutableHashMap.get(input.cache, input.key).pipe(
    O.getOrElse(() => {
      const value = input.compute()
      MutableHashMap.set(input.cache, input.key, value)
      return value
    })
  )

const makeCompilerSession = (root: string): CompilerSession => {
  const bundledProject = new Project({ useInMemoryFileSystem: true })
  const bundledTexts = MutableHashMap.empty<string, O.Option<string>>()
  const bundledText = (filePath: string): O.Option<string> =>
    cachedLookup({
      cache: bundledTexts,
      key: filePath,
      compute: () =>
        O.map(O.fromUndefinedOr(bundledProject.addSourceFileAtPathIfExists(filePath)), (source) => source.getFullText())
    })
  const releases = A.empty<() => void>()
  const cachedBy = <V>(input: {
    readonly isBundled: (key: string) => boolean
    readonly onBundled: (key: string) => V
    readonly onDisk: (key: string) => V
  }): ((key: string) => V) => {
    const cache = MutableHashMap.empty<string, V>()
    releases.push(() => {
      MutableHashMap.clear(cache)
    })
    return (key) =>
      input.isBundled(key) ? input.onBundled(key) : cachedLookup({ cache, key, compute: () => input.onDisk(key) })
  }
  return {
    root,
    releaseFiles: () => {
      MutableHashMap.clear(bundledTexts)
      for (const release of releases) release()
    },
    registry: ts.createDocumentRegistry(ts.sys.useCaseSensitiveFileNames, root),
    fs: {
      readText: cachedBy({
        isBundled: isBundledLibraryPath,
        onBundled: bundledText,
        onDisk: (filePath) => O.fromUndefinedOr(ts.sys.readFile(filePath))
      }),
      fileExists: cachedBy({
        isBundled: isBundledLibraryPath,
        onBundled: (filePath) => O.isSome(bundledText(filePath)),
        onDisk: (filePath) => ts.sys.fileExists(filePath)
      }),
      dirExists: cachedBy({
        isBundled: (dirPath) => dirPath === bundledLibraryDir,
        onBundled: () => true,
        onDisk: (dirPath) => ts.sys.directoryExists(dirPath)
      }),
      realpath: cachedBy({
        isBundled: isBundledLibraryPath,
        onBundled: (filePath) => filePath,
        onDisk: (filePath) =>
          O.match(O.fromUndefinedOr(ts.sys.realpath), { onNone: () => filePath, onSome: (fn) => fn(filePath) })
      })
    },
    parsedSources: MutableHashMap.empty(),
    pathHashes: MutableHashMap.empty(),
    resolutions: MutableHashMap.empty()
  }
}

const recordRead = (input: {
  readonly session: CompilerSession
  readonly inputs: MutableHashMap.MutableHashMap<string, string>
  readonly filePath: string
}): string | undefined =>
  input.session.fs.readText(input.filePath).pipe(
    O.map((content) => {
      MutableHashMap.set(input.inputs, input.filePath, content)
      return content
    }),
    O.getOrUndefined
  )

const parseTsConfig = (input: {
  readonly session: CompilerSession
  readonly config: string
  readonly inputs: MutableHashMap.MutableHashMap<string, string>
}): ts.ParsedCommandLine => {
  const { session, config, inputs } = input
  const configText = O.getOrElse(O.fromUndefinedOr(recordRead({ session, inputs, filePath: config })), () => "")
  const json = ts.parseConfigFileTextToJson(config, configText)
  const parseHost: ts.ParseConfigHost = {
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    readDirectory: ts.sys.readDirectory.bind(ts.sys),
    fileExists: session.fs.fileExists,
    directoryExists: session.fs.dirExists,
    realpath: session.fs.realpath,
    readFile: (filePath) => recordRead({ session, inputs, filePath })
  }
  const dir = Str.replace(/\/[^/]*$/, "")(config)
  return ts.parseJsonConfigFileContent(
    O.getOrElse(O.fromUndefinedOr(json.config), () => ({})),
    parseHost,
    dir,
    undefined,
    config
  )
}

const sourceModeOf = (languageVersionOrOptions: ts.ScriptTarget | ts.CreateSourceFileOptions): string =>
  typeof languageVersionOrOptions === "number"
    ? `${languageVersionOrOptions}`
    : `${languageVersionOrOptions.languageVersion}:${O.getOrElse(O.fromUndefinedOr(languageVersionOrOptions.impliedNodeFormat), () => "none")}:${O.getOrElse(O.fromUndefinedOr(languageVersionOrOptions.jsDocParsingMode), () => "none")}`

/**
 * The file as one project reads it. An installed declaration is parsed once for every project that reads it in the
 * same mode, since no other option changes what it parses to.
 */
const sessionSourceFile = (input: {
  readonly session: CompilerSession
  readonly bucketKey: string
  readonly fileName: string
  readonly languageVersionOrOptions: ts.ScriptTarget | ts.CreateSourceFileOptions
  readonly fresh: boolean
}): ts.SourceFile | undefined => {
  const { session, bucketKey, fileName, languageVersionOrOptions, fresh } = input
  const installed = isInstalledDeclaration(fileName)
  const bucket = installed ? "installed" : bucketKey
  const key = `${bucket}\u0000${sourceModeOf(languageVersionOrOptions)}\u0000${fileName}`
  if (!fresh) {
    const existing = MutableHashMap.get(session.parsedSources, key)
    if (O.isSome(existing)) return existing.value
  }
  return session.fs.readText(fileName).pipe(
    O.map((text) => {
      const parsed = installed
        ? parseInstalled({ fileName, text, mode: languageVersionOrOptions })
        : ts.createSourceFile(fileName, text, languageVersionOrOptions, true)
      MutableHashMap.set(session.parsedSources, key, parsed)
      return parsed
    }),
    O.getOrUndefined
  )
}

// Programs with the same resolution options share what an import means. A shared answer reads no package.json
// again, so only a program whose inputs are never hashed may use one.
const shareResolutions = (input: {
  readonly session: CompilerSession
  readonly bucketKey: string
  readonly host: ts.CompilerHost
  readonly options: ts.CompilerOptions
}): void => {
  const { session, bucketKey, host, options } = input
  const cache = cachedLookup({
    cache: session.resolutions,
    key: bucketKey,
    compute: () => ts.createModuleResolutionCache(session.root, host.getCanonicalFileName, options)
  })
  host.getModuleResolutionCache = () => cache
  host.resolveModuleNameLiterals = (literals, containingFile, redirected, settings, source) =>
    A.map(A.fromIterable(literals), (literal) =>
      ts.resolveModuleName(
        literal.text,
        containingFile,
        settings,
        host,
        cache,
        redirected,
        ts.getModeForUsageLocation(source, literal, settings)
      )
    )
}

// The program of these roots, with every text it read recorded by its path.
const programOfRoots = (input: {
  readonly session: CompilerSession
  readonly parsed: Pick<ts.ParsedCommandLine, "options" | "projectReferences">
  readonly rootNames: ReadonlyArray<string>
  readonly inputs: MutableHashMap.MutableHashMap<string, string>
  readonly shareResolved: boolean
}): ts.Program => {
  const { session, parsed, rootNames, inputs } = input
  const bucketKey = session.registry.getKeyForCompilationSettings(parsed.options)
  const host = ts.createCompilerHost(parsed.options, true)
  host.getCurrentDirectory = () => session.root
  host.fileExists = session.fs.fileExists
  host.directoryExists = session.fs.dirExists
  host.realpath = session.fs.realpath
  host.readFile = (filePath) => recordRead({ session, inputs, filePath })
  host.getDefaultLibLocation = () => bundledLibraryDir
  host.getDefaultLibFileName = (options) => `${bundledLibraryDir}/${ts.getDefaultLibFileName(options)}`
  host.getSourceFile = (fileName, languageVersionOrOptions, _onError, shouldCreateNewSourceFile) =>
    sessionSourceFile({
      session,
      bucketKey,
      fileName,
      languageVersionOrOptions,
      fresh: shouldCreateNewSourceFile === true
    })
  if (input.shareResolved) shareResolutions({ session, bucketKey, host, options: parsed.options })
  const program = ts.createProgram(
    O.match(O.fromUndefinedOr(parsed.projectReferences), {
      onNone: () => ({ rootNames, options: parsed.options, host }),
      onSome: (projectReferences) => ({ rootNames, options: parsed.options, host, projectReferences })
    })
  )
  // The compiler can also supply library sources from memory, under a folder of its own at the top of the
  // disk: such a file is named by its file name alone, or its name would count the root's depth.
  for (const source of program.getSourceFiles()) {
    const name = program.isSourceFileDefaultLibrary(source)
      ? `${typescriptLibrary}${A.lastNonEmpty(Str.split("/")(source.fileName))}`
      : source.fileName
    MutableHashMap.set(inputs, name, source.text)
  }
  return program
}

const compileConfig = (input: {
  readonly session: CompilerSession
  readonly config: string
  readonly roots?: ReadonlyArray<string>
}): CompiledConfig => {
  const { session, config, roots } = input
  const inputs = MutableHashMap.empty<string, string>()
  const configured = parseTsConfig({ session, config, inputs })
  const parsed =
    roots === undefined
      ? configured
      : {
          options: { ...configured.options, allowJs: true, noEmit: true },
          fileNames: roots
        }
  // A project may include its test folder. Generated tests must not become roots merely because
  // a previous check wrote them. An explicit import still reaches the compiler and the fingerprint.
  const rootNames = A.filter(
    parsed.fileNames,
    (file) =>
      (roots !== undefined || (!isWrittenExample(file) && !Str.endsWith(`/${encodedTestFile}`)(file))) &&
      session.fs.fileExists(file)
  )
  const program = programOfRoots({ session, parsed, rootNames, inputs, shareResolved: roots !== undefined })
  return { config, program, inputs }
}

// A checker keeps the types of every package it has read, and one for the whole workspace fills a hosted runner's
// memory. A program is released after its last package.
const packagesTogether = 26

/** Projects one program can hold, and that program when it is asked for. */
interface ProjectsTogether {
  readonly configs: ReadonlyArray<string>
  readonly compile: () => ReadonlyArray<CompiledConfig>
}

// The modules of packages whose one project has the same compiler options, in one program for every few of them. A
// program for each package would resolve Effect's types, and those of the packages they share, once for each. A
// package with several projects is left out: which of them holds a file follows their order.
const projectsTogether = (input: {
  readonly session: CompilerSession
  readonly packages: ReadonlyArray<DocPackage>
  readonly configs: ReadonlyArray<ReadonlyArray<string>>
}): ReadonlyArray<ProjectsTogether> => {
  const { session, configs } = input
  const read = HashSet.fromIterable(
    A.flatMap(input.packages, (pkg) => A.map(pkg.files, (file) => `${session.root}/${file}`))
  )
  const uses = A.groupBy(A.flatten(configs), identity)
  const alone = A.filter(
    A.flatten(A.filter(configs, (paths) => paths.length === 1)),
    (path) => uses[path]?.length === 1
  )
  const projects = A.map(alone, (config) => {
    const inputs = MutableHashMap.empty<string, string>()
    return { config, inputs, parsed: parseTsConfig({ session, config, inputs }) }
  })
  // The path of the config is the one option that always differs.
  const groups = A.groupBy(projects, ({ parsed }) =>
    Formatter.format({ ...parsed.options, configFilePath: undefined, references: parsed.projectReferences })
  )
  const parts = A.flatMap(R.values(groups), (same) => A.chunksOf(same, packagesTogether))
  return A.map(parts, (group) => ({
    configs: A.map(group, ({ config }) => config),
    compile: () => {
      const inputs = MutableHashMap.fromIterable(A.flatMap(group, (project) => A.fromIterable(project.inputs)))
      // A package's ambient declarations are in no import, so they stay roots beside the modules read.
      const rootNames = A.flatMap(group, ({ parsed }) =>
        A.filter(parsed.fileNames, (file) => HashSet.has(read, file) || Str.endsWith(".d.ts")(file))
      )
      const { parsed } = A.headNonEmpty(group)
      const program = programOfRoots({ session, parsed, rootNames, inputs, shareResolved: false })
      return A.map(group, ({ config }) => ({ config, program, inputs }))
    }
  }))
}

// The parsed files an inventory scan keeps for its next groups. Most are declarations of dependencies that several
// groups read, so dropping them costs parsing them again. All of them together held more memory than any one program.
const parsedTogether = 6_000

// A parsed file keeps the symbols a checker bound to it, so the files go before the next program is made.
const releaseParsed = (session: CompilerSession): void => {
  MutableHashMap.clear(session.parsedSources)
  collectReleased()
}

/**
 * Compile git-listed inventory groups with a common source cache. A scan owns its session. Dropping
 * the session also releases the file system closures and their cached texts before the next tree.
 *
 * **Details**
 *
 * A group that starts with more than `parsedFiles` parsed files in the cache starts with none instead. Texts and
 * resolutions stay, so every group of a scan reads the same tree.
 *
 * @category constructors
 */
export const inventorySession = (input: { readonly root: string; readonly parsedFiles?: number }) =>
  Effect.acquireRelease(
    Effect.sync(() => makeCompilerSession(input.root)),
    (session) =>
      Effect.sync(() => {
        MutableHashMap.clear(session.parsedSources)
        MutableHashMap.clear(session.pathHashes)
        MutableHashMap.clear(session.resolutions)
        session.releaseFiles()
      })
  ).pipe(
    Effect.map((session) => ({ config, roots }: { readonly config: string; readonly roots: ReadonlyArray<string> }) => {
      if (MutableHashMap.size(session.parsedSources) > (input.parsedFiles ?? parsedTogether)) releaseParsed(session)
      return compileConfig({ session, config, roots }).program
    })
  )

const unreadPackageModule = (input: {
  readonly file: string
  readonly moduleName: string
  readonly packageName: string
  readonly exported: boolean
  readonly hash: string
  readonly dir: string
}): ReadModule => ({
  file: input.file,
  moduleName: input.moduleName,
  packageName: input.packageName,
  public: input.exported,
  hash: input.hash,
  parts: unreadModule(input.file),
  apis: [],
  fingerprintSources: [],
  diagnostics: [
    { code: "tsconfig", message: `${input.file} is in no program of ${input.dir}/tsconfig.json`, range: [0, 0] }
  ]
})

const readPackageFile = (input: {
  readonly session: CompilerSession
  readonly pkg: DocPackage
  readonly file: string
  readonly hash: string
  readonly signatures: DocSignatures
  readonly captureFingerprints: boolean
  readonly pagesOnly: boolean
  readonly configs: ReadonlyArray<string>
  readonly programOf: (config: string) => ts.Program
}): ReadModule => {
  const { session, pkg, file, hash, signatures, captureFingerprints, pagesOnly, configs, programOf } = input
  const absolute = `${session.root}/${file}`
  const named = moduleIn(pkg)(file)
  const found = A.findFirst(configs, (config) => {
    const program = programOf(config)
    return O.map(O.fromNullishOr(program.getSourceFile(absolute)), (sourceFile) => ({ program, sourceFile }))
  })
  return O.match(found, {
    onNone: () =>
      unreadPackageModule({
        file,
        moduleName: named.moduleName,
        packageName: pkg.name,
        exported: named.exported,
        hash,
        dir: pkg.dir
      }),
    onSome: ({ program, sourceFile }) => {
      const context: SourceContext = {
        root: session.root,
        file,
        moduleName: named.moduleName,
        exported: named.exported,
        checker: program.getTypeChecker(),
        program
      }
      const reading = readSource({ context, sourceFile, signatures, captureFingerprints, pagesOnly })
      return {
        file,
        moduleName: named.moduleName,
        packageName: pkg.name,
        public: named.exported,
        hash,
        parts: reading.module,
        apis: reading.apis,
        fingerprintSources: reading.fingerprintSources,
        diagnostics: reading.diagnostics
      }
    }
  })
}

// Every file of a package read in the program that holds it; a file no program holds is named, not read.
const readPackage = (input: {
  readonly session: CompilerSession
  readonly pkg: DocPackage
  readonly signatures: DocSignatures
  readonly hashes?: ReadonlyArray<string>
  readonly captureFingerprints?: boolean
  readonly pagesOnly?: boolean
  readonly compiled?: ReadonlyArray<CompiledConfig>
}): ReadonlyArray<ReadModule> => {
  const { session, pkg } = input
  const configs = configsOf(`${session.root}/${pkg.dir}/tsconfig.json`)
  const programs = MutableHashMap.empty<string, ts.Program>()
  const compiledEntries = O.getOrElse(O.fromUndefinedOr(input.compiled), () => A.empty<CompiledConfig>())
  for (const entry of compiledEntries) MutableHashMap.set(programs, entry.config, entry.program)
  const programOf = (config: string): ts.Program =>
    cachedLookup({
      cache: programs,
      key: config,
      compute: () => compileConfig({ session, config }).program
    })
  const hashes = O.getOrElse(O.fromUndefinedOr(input.hashes), () => A.empty<string>())
  return A.map(pkg.files, (file, index) =>
    readPackageFile({
      session,
      pkg,
      file,
      hash: O.getOrElse(A.get(hashes, index), () => ""),
      signatures: input.signatures,
      captureFingerprints: input.captureFingerprints === true,
      pagesOnly: input.pagesOnly === true,
      configs,
      programOf
    })
  )
}

// The records of every file joined into a model: a second record of an id left out, the collision flags counted, each
// link resolved, and each `@see` link that resolves to no record named in its file's findings. A link to a declaration
// in an unread file has no record here, and another record of its name is not what it means.
const modelOf = (input: {
  readonly modules: ReadonlyArray<ReadModule>
  readonly unread: HashSet.HashSet<string>
  readonly generatedAt: string
  readonly inputHash: string
  readonly signatures: DocSignatures
}): DocModel.Encoded => {
  const modules = A.dedupeWith(input.modules, (self, that) => self.moduleName === that.moduleName)
  // Keyed by id: comparing each record with every one kept takes seconds over the whole workspace. The map gives its
  // values in the order they were first set.
  const firstById = MutableHashMap.empty<string, DocApi.Encoded>()
  for (const module of input.modules) {
    for (const api of module.apis) {
      if (!MutableHashMap.has(firstById, api.id)) MutableHashMap.set(firstById, api.id, api)
    }
  }
  const unique = firstById.pipe(MutableHashMap.values, A.fromIterable)
  const byFqn = A.groupBy(unique, (api) => api.apiFqn)
  const counted = A.map(unique, (api) => ({
    ...api,
    hasFqnCollision: (byFqn[api.apiFqn]?.length ?? 0) > 1
  }))
  const byRecords = linkResolver(counted)
  const resolve = (place: Parameters<typeof byRecords>[0]) => {
    const here = byRecords(place)
    return (link: DocLink.Encoded): DocLinkResolution.Encoded =>
      O.exists(O.fromNullishOr(link.symbol), (symbol) => HashSet.has(input.unread, symbol.file))
        ? DocLinkResolution.cases.Unresolved.make({ reason: "NotFound", candidates: [] })
        : here(link)
  }
  const apis = A.map(counted, (api): DocApi.Encoded => {
    const here = resolve({ moduleName: api.moduleName, namespacePath: api.namespacePath })
    const resolved = (link: DocLink.Encoded): DocLink.Encoded => ({ ...link, resolution: here(link) })
    return {
      ...api,
      links: A.map(api.links, resolved),
      see: A.map(api.see, (see) => ({ ...see, links: A.map(see.links, resolved) }))
    }
  })
  const parts = A.map(modules, (module): ModuleParts => {
    const here = resolve({ moduleName: module.moduleName, namespacePath: [] })
    const resolved = (link: DocLink.Encoded): DocLink.Encoded => ({ ...link, resolution: here(link) })
    return {
      ...module.parts,
      signatureLinks: A.map(module.parts.signatureLinks ?? [], resolved),
      links: A.map(module.parts.links, resolved),
      see: A.map(module.parts.see, (see) => ({ ...see, links: A.map(see.links, resolved) }))
    }
  })
  const seeHolders: ReadonlyArray<{ readonly file: string; readonly see: ReadonlyArray<DocSeeTag.Encoded> }> = [
    ...A.map(modules, (module, index) => ({
      file: module.file,
      see: A.get(parts, index).pipe(
        O.map((part) => part.see),
        O.getOrElse(() => A.empty<DocSeeTag.Encoded>())
      )
    })),
    ...A.map(apis, (api) => ({ file: api.source.file, see: api.see }))
  ]
  const unresolvedSee = A.groupBy(
    A.flatMap(seeHolders, ({ file, see }) =>
      A.flatMap(see, (tag) =>
        A.flatMap(tag.links, (link) => {
          const range = link.range
          if (range === null) return []
          return DocLinkResolution.match(link.resolution, {
            Resolved: () => [],
            Unresolved: ({ reason, candidates }) => [
              {
                file,
                diagnostic: {
                  code: "public-see-target",
                  message:
                    reason === "Ambiguous"
                      ? `@see link ${link.raw} is ambiguous; it must resolve to exactly one record. Candidates: ${A.join(candidates, ", ")}`
                      : `@see link ${link.raw} does not resolve to a record of the model`,
                  range
                } satisfies DocDiagnostic.Encoded
              }
            ]
          })
        })
      )
    ),
    ({ file }) => file
  )
  return {
    version: 1,
    generatedBy: "@beep/repo-cli",
    generatedAt: input.generatedAt,
    inputHash: input.inputHash,
    signatures: input.signatures,
    modules: A.map(modules, (module, index) => ({
      id: `module:${module.moduleName}`,
      moduleName: module.moduleName,
      packageName: module.packageName,
      ...(module.public ? { public: true } : {}),
      file: module.file,
      hash: module.hash,
      ...O.getOrElse(A.get(parts, index), () => module.parts),
      diagnostics: A.appendAll(
        module.diagnostics,
        R.get(unresolvedSee, module.file).pipe(
          O.getOrElse(() => []),
          A.map(({ diagnostic }) => diagnostic)
        )
      )
    })),
    apis
  }
}

/**
 * The extractor reading the repository: its packages from git's list of files, each read in its own programs.
 *
 * @category layers
 */
export const DocExtractorLive: Layer.Layer<DocExtractor, never, Repo> = Layer.effect(
  DocExtractor,
  Effect.gen(function* () {
    const repo = yield* Repo
    const encoder = new TextEncoder()

    const packages: DocExtractorShape["packages"] = Effect.gen(function* () {
      const listed = yield* listPresentFiles({
        keep: (file) =>
          /^(apps|packages)\//.test(file) &&
          (Str.endsWith("/package.json")(file) ||
            Str.endsWith("/tsconfig.json")(file) ||
            (Str.includes("/src/")(file) && isOwnSource(file))),
        concurrency: 16
      })
      if (Result.isFailure(listed)) {
        return yield* RepoError.make({
          path: "git ls-files",
          message: `git could not list the files: ${listed.failure}`
        })
      }
      const files = listed.success
      const kitFiles = yield* hashedKitFiles()
      const kit = HashSet.fromIterable(kitFiles)
      const dirs = A.sort(
        A.filter(
          A.map(
            A.filter(
              files,
              (file) =>
                (Str.startsWith("packages/")(file) || Str.startsWith("apps/")(file)) &&
                Str.endsWith("/package.json")(file)
            ),
            Str.replace(/\/package\.json$/, "")
          ),
          (dir) => A.contains(files, `${dir}/tsconfig.json`)
        ),
        Order.String
      )
      const found = yield* Effect.forEach(
        dirs,
        Effect.fnUntraced(function* (dir): Effect.fn.Return<DocPackage, RepoError> {
          const manifest = yield* repo.json(Manifest)(repo.join(repo.root, dir, "package.json"))
          const nested = A.filter(dirs, (other) => other !== dir && Str.startsWith(`${dir}/`)(other))
          const own = A.filter(
            files,
            (file) =>
              Str.startsWith(`${dir}/src/`)(file) &&
              isOwnSource(file) &&
              !HashSet.has(kit, file) &&
              !A.some(nested, (other) => Str.startsWith(`${other}/`)(file))
          )
          return DocPackage.make({
            dir,
            name: manifest.name.pipe(
              O.filter(Str.isNonEmpty),
              O.getOrElse(() => dir)
            ),
            exports: manifest.exports,
            files: A.sort(own, Order.String)
          })
        }),
        { concurrency: 8 }
      )
      return A.sort(found, byDir)
    }).pipe(Effect.provideService(Repo, repo), Effect.withSpan("DocExtractor.packages"))

    const hashOf = (file: string): Effect.Effect<string, RepoError> =>
      Effect.flatMap(repo.bytes(repo.join(repo.root, file)), repo.sha256)

    const workspaceHash: DocExtractorShape["workspaceHash"] = Effect.fn("DocExtractor.workspaceHash")(function* (
      workspace: ReadonlyArray<DocPackage>
    ): Effect.fn.Return<string, RepoError> {
      // Every package, not only those chosen: a package's signatures and links read the types of those it imports.
      const rootConfigs = yield* listPresentFiles({
        keep: (file) => /^tsconfig[^/]*\.json$/.test(file) || file === "bun.lock",
        concurrency: 16
      }).pipe(Effect.map(Result.getOrElse(() => A.empty<string>())), Effect.provideService(Repo, repo))
      const read = [
        ...A.sort(rootConfigs, Order.String),
        ...A.flatMap(workspace, (pkg) => [
          `${pkg.dir}/package.json`,
          ...A.filter(configsFromRoot(repo.root)(pkg), (config) => Str.isNonEmpty(config)),
          ...pkg.files
        ])
      ]
      const lines = yield* Effect.forEach(
        A.dedupe(read),
        (file) => Effect.map(hashOf(file), (hash) => `${file}\u0000${hash}`),
        { concurrency: 16 }
      )
      return yield* repo.sha256(encoder.encode(A.join(lines, "\n")))
    })

    const compileOne =
      (session: CompilerSession) =>
      (config: string): Effect.Effect<CompiledConfig, RepoError> =>
        Effect.try({
          try: () => compileConfig({ session, config }),
          catch: (cause) => RepoError.make({ path: config, message: Formatter.format(cause) })
        })

    const hashCached = Effect.fnUntraced(function* (input: {
      readonly session: CompilerSession
      readonly path: string
      readonly content: string
    }): Effect.fn.Return<string, RepoError> {
      const existing = MutableHashMap.get(input.session.pathHashes, input.path)
      if (O.isSome(existing)) return existing.value
      const hash = yield* repo.sha256(encoder.encode(input.content))
      MutableHashMap.set(input.session.pathHashes, input.path, hash)
      return hash
    })

    const hashEntriesOf = (input: {
      readonly session: CompilerSession
      readonly compiled: Iterable<CompiledConfig>
    }): Effect.Effect<HashMap.HashMap<string, string>, RepoError> =>
      Effect.reduce(
        input.compiled,
        () => HashMap.empty<string, string>(),
        Effect.fnUntraced(function* (computed, entry): Effect.fn.Return<HashMap.HashMap<string, string>, RepoError> {
          return yield* Effect.reduce(
            entry.inputs,
            () => computed,
            Effect.fnUntraced(function* (
              hashes,
              [filename, content]
            ): Effect.fn.Return<HashMap.HashMap<string, string>, RepoError> {
              const path = Str.startsWith(typescriptLibrary)(filename) ? filename : repo.relative(filename, repo.root)
              // A file above the root is no part of the commit: a worktree's compiler looking for an untyped
              // package's types finds the enclosing checkout's node_modules, which a clone elsewhere has not.
              if (isOutside(path) || HashMap.has(hashes, path)) return hashes
              const hash = yield* hashCached({ session: input.session, path, content })
              return HashMap.set(hashes, path, hash)
            })
          )
        })
      )

    // Every file the programs read, with its hash. Packages read in one program share this list.
    const programLines = (input: {
      readonly session: CompilerSession
      readonly compiled: Iterable<CompiledConfig>
    }): Effect.Effect<ReadonlyArray<string>, RepoError> =>
      Effect.map(hashEntriesOf(input), (computed) =>
        computed.pipe(
          A.fromIterable,
          A.map(([path, hash]) => `${path}\u0000${hash}`),
          A.sort(Order.String)
        )
      )

    const hashFromProgram = Effect.fnUntraced(function* (input: {
      readonly chosen: ReadonlyArray<DocPackage>
      readonly signatures: DocSignatures
      readonly published: boolean
      readonly workspaceHash: string
      readonly program: ReadonlyArray<string>
    }): Effect.fn.Return<string, RepoError> {
      const asked = [
        `signatures\u0000${input.signatures}`,
        ...(input.published ? ["published"] : []),
        ...A.map(input.chosen, (pkg) => `package\u0000${pkg.dir}`)
      ]
      return yield* repo.sha256(
        encoder.encode(A.join([hashVersion, input.workspaceHash, ...asked, ...input.program], "\n"))
      )
    })

    const compileWorkspace = Effect.fnUntraced(function* ({
      packages: chosen,
      signatures,
      unread,
      workspaceHash
    }: Asked<"inputHash">): Effect.fn.Return<
      { readonly session: CompilerSession; readonly workspace: WorkspacePrograms; readonly hash: string },
      RepoError
    > {
      // Several packages may reference the same project. Record the final reader before compiling it once.
      const last = MutableHashMap.empty<string, number>()
      const configs = A.map(chosen, (pkg, index) => {
        const paths = configsOf(repo.join(repo.root, pkg.dir, "tsconfig.json"))
        for (const path of paths) MutableHashMap.set(last, path, index)
        return paths
      })
      const session = makeCompilerSession(repo.root)
      const programs = MutableHashMap.empty<string, CompiledConfig>()
      const compile = compileOne(session)
      if (unread !== undefined) {
        const together = yield* Effect.try({
          try: () => A.flatMap(projectsTogether({ session, packages: chosen, configs }), (group) => group.compile()),
          catch: (cause) => RepoError.make({ path: "docs model --published", message: Formatter.format(cause) })
        })
        for (const entry of together) MutableHashMap.set(programs, entry.config, entry)
      }
      yield* Effect.forEach(
        Effect.fnUntraced(function* (path): Effect.fn.Return<void, RepoError> {
          const entry = yield* compile(path)
          MutableHashMap.set(programs, path, entry)
        }),
        { concurrency: 1, discard: true }
      )(
        last.pipe(
          MutableHashMap.keys,
          A.fromIterable,
          A.filter((path) => !MutableHashMap.has(programs, path))
        )
      )
      // Projects compiled together have the same inputs, which are hashed once.
      const compiled = A.dedupeWith(
        programs.pipe(MutableHashMap.values, A.fromIterable),
        (self, that) => self.inputs === that.inputs
      )
      const program = yield* programLines({ session, compiled })
      const hash = yield* hashFromProgram({
        chosen,
        signatures,
        published: unread !== undefined,
        workspaceHash,
        program
      })
      return { session, workspace: { programs, configs, last }, hash }
    })

    const hashFor = (input: Asked<"inputHash">) => Effect.map(compileWorkspace(input), (workspace) => workspace.hash)

    const read = (input: Parameters<typeof readPackage>[0]) =>
      Effect.try({
        try: () => readPackage(input),
        catch: (cause) =>
          RepoError.make({
            path: `${input.pkg.dir}/tsconfig.json`,
            message: `${input.pkg.dir} could not be read by TypeScript: ${Formatter.format(cause)}`
          })
      })

    const readWorkspace = Effect.fnUntraced(function* (input: {
      readonly packages: ReadonlyArray<DocPackage>
      readonly signatures: DocSignatures
      readonly session: CompilerSession
      readonly pagesOnly?: boolean
      readonly workspace?: WorkspacePrograms
    }): Effect.fn.Return<ReadonlyArray<ReadModule>, RepoError> {
      const modules = yield* Effect.forEach(
        input.packages,
        Effect.fnUntraced(function* (pkg, index): Effect.fn.Return<ReadonlyArray<ReadModule>, RepoError> {
          const hashes = yield* Effect.forEach(pkg.files, hashOf, { concurrency: 16 })
          const { session, signatures, workspace, pagesOnly = false } = input
          if (workspace === undefined) return yield* read({ session, pkg, signatures, hashes })
          const paths = workspace.configs[index] ?? []
          const compiled = A.flatMap(paths, (path) => workspace.programs.pipe(MutableHashMap.get(path), O.toArray))
          const result = yield* read({ session, pkg, signatures, hashes, compiled, pagesOnly })
          // Only this package's temporary array can now refer to the spent entries. It dies with this iteration.
          for (const path of paths) {
            if (workspace.last.pipe(MutableHashMap.get(path), O.contains(index)))
              MutableHashMap.remove(workspace.programs, path)
          }
          return result
        }),
        { concurrency: 1 }
      )
      return A.flatten(modules)
    })

    const decodeModel = Effect.fnUntraced(function* (input: {
      readonly modules: ReadonlyArray<ReadModule>
      readonly generatedAt: O.Option<DateTime.Utc>
      readonly inputHash: string
      readonly signatures: DocSignatures
      readonly unread?: HashSet.HashSet<string>
    }): Effect.fn.Return<DocModel, RepoError> {
      const now = O.isSome(input.generatedAt) ? input.generatedAt.value : yield* DateTime.now
      const encoded = modelOf({
        modules: input.modules,
        unread: input.unread ?? HashSet.empty<string>(),
        generatedAt: DateTime.formatIso(now),
        inputHash: input.inputHash,
        signatures: input.signatures
      })
      return yield* DocModel.decodeEffect(encoded).pipe(
        Effect.mapError((cause) =>
          RepoError.make({
            path: "docs model",
            message: `the model read from the sources does not keep its schema: ${cause.message}`
          })
        )
      )
    })

    const preparedFromProgram = Effect.fnUntraced(function* (input: {
      readonly session: CompilerSession
      readonly workspaceHash: string
      readonly pkg: DocPackage
      readonly signatures: DocSignatures
      readonly compiled: ReadonlyArray<CompiledConfig>
      readonly program: ReadonlyArray<string>
    }): Effect.fn.Return<PreparedDocPackage, RepoError> {
      const { signatures, compiled } = input
      const hash = yield* hashFromProgram({
        chosen: [input.pkg],
        signatures,
        published: false,
        workspaceHash: input.workspaceHash,
        program: input.program
      })
      const extract = Effect.fn("DocExtractor.preparedModel")(function* (
        generatedAt: O.Option<DateTime.Utc>
      ): Effect.fn.Return<DocModel, RepoError> {
        const hashes = yield* Effect.forEach(input.pkg.files, hashOf, { concurrency: 16 })
        const modules = yield* read({ session: input.session, pkg: input.pkg, signatures, hashes, compiled })
        return yield* decodeModel({ modules, generatedAt, inputHash: hash, signatures })
      })
      return { pkg: input.pkg, inputHash: hash, extract }
    })

    const preparedFromPkg = Effect.fnUntraced(function* (
      input: Pick<Parameters<typeof preparedFromProgram>[0], "session" | "workspaceHash" | "pkg" | "signatures">
    ): Effect.fn.Return<PreparedDocPackage, RepoError> {
      const { session } = input
      const configs = configsOf(`${repo.root}/${input.pkg.dir}/tsconfig.json`)
      const compiled = yield* Effect.forEach(configs, compileOne(session), { concurrency: 1 })
      const program = yield* programLines({ session, compiled })
      return yield* preparedFromProgram({ ...input, compiled, program })
    })

    const preparePackage: DocExtractorShape["preparePackage"] = (input) =>
      Effect.suspend(() =>
        preparedFromPkg({
          session: makeCompilerSession(repo.root),
          workspaceHash: input.workspaceHash,
          pkg: input.package,
          signatures: "Every"
        })
      )

    const preparePackages: DocExtractorShape["laws"]["preparePackages"] = Effect.fn("DocExtractor.preparePackages")(
      function* (input): Effect.fn.Return<void, RepoError> {
        const { packages: chosen, workspaceHash, onPackage } = input
        const signatures = "Overloads"
        const session = makeCompilerSession(repo.root)
        const configs = A.map(chosen, (pkg) => configsOf(`${repo.root}/${pkg.dir}/tsconfig.json`))
        const groups = yield* Effect.try({
          try: () => projectsTogether({ session, packages: chosen, configs }),
          catch: (cause) =>
            RepoError.make({ path: "docs model --workspace-inputs-only", message: Formatter.format(cause) })
        })
        const inGroup = HashSet.fromIterable(A.flatMap(groups, (group) => group.configs))
        const byConfig = HashMap.fromIterable(
          A.flatMap(A.zip(chosen, configs), ([pkg, paths]) => A.map(paths, (path) => [path, pkg] as const))
        )
        // One program at a time: each is released with its group, and the files parsed for it before the next.
        yield* Effect.forEach(
          groups,
          Effect.fnUntraced(function* (group): Effect.fn.Return<void, RepoError> {
            const together = yield* Effect.try({
              try: () => {
                releaseParsed(session)
                return group.compile()
              },
              catch: (cause) => RepoError.make({ path: A.join(group.configs, ", "), message: Formatter.format(cause) })
            })
            const program = yield* programLines({ session, compiled: A.take(together, 1) })
            yield* Effect.forEach(
              together,
              Effect.fnUntraced(function* (entry): Effect.fn.Return<void, RepoError> {
                const pkg = HashMap.get(byConfig, entry.config)
                if (O.isNone(pkg)) return
                const prepared = yield* preparedFromProgram({
                  session,
                  workspaceHash,
                  pkg: pkg.value,
                  signatures,
                  compiled: [entry],
                  program
                })
                yield* onPackage(prepared)
              }),
              { concurrency: 1, discard: true }
            )
          }),
          { concurrency: 1, discard: true }
        )
        yield* Effect.forEach(
          A.filter(A.zip(chosen, configs), ([, paths]) => !A.some(paths, (path) => HashSet.has(inGroup, path))),
          Effect.fnUntraced(function* ([pkg]): Effect.fn.Return<void, RepoError> {
            releaseParsed(session)
            const prepared = yield* preparedFromPkg({ session, workspaceHash, pkg, signatures })
            yield* onPackage(prepared)
          }),
          { concurrency: 1, discard: true }
        )
      }
    )

    const fingerprintSources: DocExtractorShape["fingerprintSources"] = Effect.fn("DocExtractor.fingerprintSources")(
      function* (pkg): Effect.fn.Return<ReadonlyArray<FingerprintSource>, RepoError> {
        const session = makeCompilerSession(repo.root)
        const modules = yield* read({ session, pkg, signatures: "Overloads", captureFingerprints: true })
        const unread = A.flatMap(modules, (module) => A.filter(module.diagnostics, (one) => one.code === "tsconfig"))
        if (A.isReadonlyArrayNonEmpty(unread))
          return yield* RepoError.make({
            path: pkg.dir,
            message: A.join(
              A.map(unread, (one) => one.message),
              "\n"
            )
          })
        return A.dedupeWith(
          A.flatMap(modules, (module) => module.fingerprintSources),
          (self, that) => self.id === that.id
        )
      }
    )

    const workspaceFor = Effect.fn("DocExtractor.prepareWorkspace")(function* (
      input: Asked<"prepareWorkspace">
    ): Effect.fn.Return<PreparedWorkspace, RepoError> {
      const { signatures, unread } = input
      const { session, workspace, hash } = yield* compileWorkspace(input)
      const pagesOnly = unread !== undefined
      const extract = Effect.fnUntraced(function* (
        generatedAt: O.Option<DateTime.Utc>
      ): Effect.fn.Return<DocModel, RepoError> {
        const modules = yield* readWorkspace({ packages: input.packages, signatures, session, workspace, pagesOnly })
        return yield* decodeModel({
          modules,
          generatedAt,
          inputHash: hash,
          signatures,
          unread: unread ?? HashSet.empty<string>()
        })
      })
      return { inputHash: hash, extract }
    })

    const modelFor = Effect.fn("DocExtractor.model")(function* (
      input: Asked<"model">
    ): Effect.fn.Return<DocModel, RepoError> {
      const { generatedAt, signatures } = input
      if (input.inputHash === undefined) {
        const hash = yield* packages.pipe(Effect.flatMap(workspaceHash))
        const prepared = yield* workspaceFor({ packages: input.packages, signatures, workspaceHash: hash })
        return yield* prepared.extract(generatedAt)
      }
      const session = makeCompilerSession(repo.root)
      const modules = yield* readWorkspace({ packages: input.packages, signatures, session })
      return yield* decodeModel({ modules, generatedAt, inputHash: input.inputHash, signatures })
    })

    const inputHash: DocExtractorShape["inputHash"] = (input) => hashFor({ ...input, signatures: "Every" })
    const prepareWorkspace: DocExtractorShape["prepareWorkspace"] = (input) =>
      workspaceFor({ ...input, signatures: "Every" })
    const model: DocExtractorShape["model"] = (input) => modelFor({ ...input, signatures: "Every" })
    const published: DocExtractorShape["published"] = {
      prepareWorkspace: ({ packages: all, workspaceHash: hash }) => {
        const shown = publishedOf(all)
        const read = HashSet.fromIterable(A.flatMap(shown, (pkg) => pkg.files))
        const unread = HashSet.fromIterable(
          A.filter(
            A.flatMap(all, (pkg) => pkg.files),
            (file) => !HashSet.has(read, file)
          )
        )
        return workspaceFor({ packages: shown, workspaceHash: hash, signatures: "Every", unread })
      }
    }
    const laws: DocExtractorShape["laws"] = {
      inputHash: (input) => hashFor({ ...input, signatures: "Overloads" }),
      model: (input) => modelFor({ ...input, signatures: "Overloads" }),
      preparePackages
    }

    return DocExtractor.of({
      packages,
      fingerprintSources,
      workspaceHash,
      inputHash,
      prepareWorkspace,
      preparePackage,
      model,
      published,
      laws
    })
  })
)

// The project configs of a package, from the root: its tsconfig.json, those it references and those they extend,
// each once; a config outside the repository is left out.
const configsFromRoot =
  (root: string) =>
  (pkg: DocPackage): ReadonlyArray<string> => {
    const projects = configsOf(`${root}/${pkg.dir}/tsconfig.json`)
    return A.filterMap(A.dedupe([...projects, ...A.flatMap(projects, extendedOf)]), (config) =>
      Str.startsWith(`${root}/`)(config) ? Result.succeed(Str.slice(root.length + 1)(config)) : Result.failVoid
    )
  }
