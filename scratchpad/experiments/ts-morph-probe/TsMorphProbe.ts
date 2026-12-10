/**
 * ts-morph-probe: can ts-morph 28, which bundles TypeScript 6, read this TypeScript 7 workspace? For every own source
 * file of every package under `packages/` and `apps/` (the kit's hashed files left out) it loads the package's
 * TypeScript project and reads the exports, their doc blocks, the call signatures of each (a dual's overloads and the
 * blocks on them) and the declaration each `{@link X}` resolves to (through an import alias when the name is
 * imported), and it counts the type-checker's errors on the file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as PathFilter from "effect/PathFilter"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Node as MorphNode, SourceFile } from "ts-morph"
import { Node, Project, ts } from "ts-morph"

/** What the probe read from one file. */
export interface FileReading {
  readonly file: string
  readonly project: string
  readonly exports: number
  readonly exportsWithBlock: number
  readonly multiSignatureExports: number
  readonly dualExports: number
  readonly dualExportsWithTwoSignatures: number
  readonly dualsWithFewerSignatures: ReadonlyArray<string>
  readonly signatures: number
  readonly signaturesWithBlock: number
  readonly links: number
  /** Links whose name the checker resolves to a declaration, through an import alias when there is one. */
  readonly linksResolved: number
  /** Of those, links whose name is an import alias in the file, followed with `getAliasedSymbol`. */
  readonly linksThroughAlias: number
  /** Of those, links whose declaration is in another file of the repository. */
  readonly linksDeclaredElsewhere: number
  /** Of those, links whose declaration is in a dependency (`node_modules`). */
  readonly linksDeclaredInDependency: number
  /** Each resolved link: its name and the file of its declaration, from the repository's root. */
  readonly linkTargets: ReadonlyArray<LinkTarget>
  /** Names the checker finds no symbol for. */
  readonly unresolvedLinks: ReadonlyArray<string>
  /** Names with a symbol but no declaration once an alias is followed (an import that resolves nowhere). */
  readonly linksWithoutDeclaration: ReadonlyArray<string>
  readonly errors: number
  readonly errorCodes: ReadonlyArray<number>
  readonly firstErrors: ReadonlyArray<string>
}

/** A resolved link: the name as written and the file its declaration is in. */
export interface LinkTarget {
  readonly name: string
  readonly declaredIn: string
}

/** A file the probe could not read, and why. */
export interface FileFailure {
  readonly file: string
  readonly reason: string
}

/** The probe's whole result. */
export interface ProbeResult {
  readonly typescript: string
  readonly tsMorph: string
  readonly packages: number
  readonly projects: number
  readonly files: number
  readonly kitFilesLeftOut: number
  readonly readings: ReadonlyArray<FileReading>
  readonly failures: ReadonlyArray<FileFailure>
  readonly millis: number
}

const ownSources = PathFilter.select(
  ["**/src/**/*.ts", "**/src/**/*.tsx", PathFilter.exclude("**/*.d.ts", { subtree: "self" }), "!**/node_modules/**"],
  { dot: true }
)

const isOwnSource = (file: string): boolean => !PathFilter.excludes(ownSources, file)

class GitListFailed extends S.TaggedError<GitListFailed, { readonly brand: unique symbol }>()("GitListFailed", {
  code: S.Finite,
  root: S.String
}) {}

const gitFiles = Effect.fn("TsMorphProbe.gitFiles")(function* ({
  root,
  pathspec
}: {
  readonly root: string
  readonly pathspec: ReadonlyArray<string>
}): Effect.fn.Return<
  ReadonlyArray<string>,
  GitListFailed | PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(ChildProcess.make("git", ["-C", root, "ls-files", "-z", "--", ...pathspec]))
  const stdout = yield* child.stdout.pipe(Stream.drainFork(child.stderr), Stream.decodeText, Stream.mkString)
  const code = yield* child.exitCode
  if (code !== 0) return yield* GitListFailed.make({ code, root })
  return A.filter(Str.split(stdout, "\0"), Str.isNonEmpty)
}, Effect.scoped)

const paths = S.Array(S.Struct({ path: S.String })).pipe(S.withDecodingDefaultTypeKey(Effect.succeed([])))
const decodeVendorFiles = S.decodeEffect(S.fromJsonString(S.Struct({ files: paths })))
const decodeProjectReferences = S.decodeUnknownEffect(S.Struct({ references: paths }))

interface ConfigWalk {
  readonly seen: HashSet.HashSet<string>
  readonly reverseOrder: Chunk.Chunk<string>
}

/** A tsconfig and every tsconfig it references, depth first, each once. */
const walkProjectConfigs = Effect.fn("TsMorphProbe.walkProjectConfigs")(function* ({
  configPath,
  walk
}: {
  readonly configPath: string
  readonly walk: ConfigWalk
}): Effect.fn.Return<ConfigWalk, PlatformError.PlatformError | S.SchemaError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  if (HashSet.has(walk.seen, configPath) || !(yield* fs.exists(configPath))) return walk
  const visited: ConfigWalk = {
    seen: HashSet.add(walk.seen, configPath),
    reverseOrder: Chunk.prepend(walk.reverseOrder, configPath)
  }
  const text = yield* fs.readFileString(configPath)
  const parsed = ts.parseConfigFileTextToJson(configPath, text)
  if (O.isSome(O.fromUndefinedOr(parsed.error))) return visited
  const { references } = yield* decodeProjectReferences(parsed.config)
  return yield* Effect.reduce(
    references,
    () => visited,
    (state, reference) => {
      const target = path.join(path.dirname(configPath), reference.path)
      return walkProjectConfigs({
        configPath: Str.endsWith(target, ".json") ? target : path.join(target, "tsconfig.json"),
        walk: state
      })
    }
  )
})

const projectConfigs = (configPath: string) =>
  walkProjectConfigs({ configPath, walk: { seen: HashSet.empty(), reverseOrder: Chunk.empty() } }).pipe(
    Effect.map(({ reverseOrder }) => reverseOrder.pipe(Chunk.reverse, Chunk.toReadonlyArray))
  )

const docBlockOf = (node: MorphNode): boolean => {
  const holder = O.fromUndefinedOr(Node.isVariableDeclaration(node) ? node.getVariableStatement() : node)
  return O.exists(
    holder,
    (declaration) => Node.isJSDocable(declaration) && A.isReadonlyArrayNonEmpty(declaration.getJsDocs())
  )
}

interface LinkReading {
  readonly links: number
  readonly resolved: number
  readonly throughAlias: number
  readonly elsewhere: number
  readonly inDependency: number
  readonly targets: ReadonlyArray<LinkTarget>
  readonly unresolved: ReadonlyArray<string>
  readonly withoutDeclaration: ReadonlyArray<string>
}

type LinkResolution = Data.TaggedEnum<{
  readonly Unresolved: { readonly text: string }
  readonly WithoutDeclaration: { readonly text: string }
  readonly Resolved: {
    readonly target: LinkTarget
    readonly isAlias: boolean
    readonly inDependency: boolean
    readonly elsewhere: boolean
  }
}>
const LinkResolution = Data.taggedEnum<LinkResolution>()

/** The name a `@see` tag or a `{@link X}` names, when the node is one and names something. */
const linkNameOf = (node: ts.Node): O.Option<ts.Node> => {
  if (ts.isJSDocSeeTag(node)) return O.map(O.fromUndefinedOr(node.name), (reference) => reference.name)
  if (ts.isJSDocLinkLike(node)) return O.fromUndefinedOr(node.name)
  return O.none()
}

/** The doc blocks attached to a node and owned by it, which TypeScript's walker omits. */
const ownDocBlocksOf = (node: ts.Node): ReadonlyArray<ts.Node> =>
  A.filter(ts.getJSDocCommentsAndTags(node), (doc) => ts.isJSDoc(doc) && doc.parent === node)

/**
 * Every `{@link X}` in the file's doc blocks and every `@see` name, read to the declaration the name means. The symbol
 * at a link's name is, for an imported name, the import alias in this file; `getAliasedSymbol` follows it to the
 * declaration, which is what the model's `DocLinkSymbol` records.
 */
const readLinks = ({
  file,
  checker,
  relative
}: {
  readonly file: SourceFile
  readonly checker: ts.TypeChecker
  readonly relative: (file: string) => string
}): LinkReading => {
  const here = file.getFilePath()
  const read = (name: ts.Node): LinkResolution => {
    const text = name.getText()
    const symbol = O.fromUndefinedOr(checker.getSymbolAtLocation(name))
    if (O.isNone(symbol)) return LinkResolution.Unresolved({ text })
    const isAlias = (symbol.value.flags & ts.SymbolFlags.Alias) !== 0
    const target = isAlias ? checker.getAliasedSymbol(symbol.value) : symbol.value
    const declaration = O.flatMap(O.fromUndefinedOr(target.getDeclarations()), A.head)
    if (O.isNone(declaration)) return LinkResolution.WithoutDeclaration({ text })
    const declaredIn = declaration.value.getSourceFile().fileName
    const path = relative(declaredIn)
    const inDependency = /(^|\/)node_modules\//.test(path)
    return LinkResolution.Resolved({
      target: { name: text, declaredIn: path },
      isAlias,
      inDependency,
      elsewhere: !inDependency && declaredIn !== here
    })
  }
  let reversedNames = Chunk.empty<ts.Node>()
  const visit = (node: ts.Node): void => {
    const name = linkNameOf(node)
    if (O.isSome(name)) reversedNames = Chunk.prepend(reversedNames, name.value)
    A.forEach(ownDocBlocksOf(node), visit)
    ts.forEachChild(node, visit)
  }
  visit(file.compilerNode)
  const links = reversedNames.pipe(Chunk.reverse, Chunk.toReadonlyArray, A.map(read))
  const resolved = A.filter(links, LinkResolution.$is("Resolved"))
  return {
    links: links.length,
    resolved: resolved.length,
    throughAlias: A.filter(resolved, (link) => link.isAlias).length,
    inDependency: A.filter(resolved, (link) => link.inDependency).length,
    elsewhere: A.filter(resolved, (link) => link.elsewhere).length,
    targets: A.map(resolved, (link) => link.target),
    unresolved: A.map(A.filter(links, LinkResolution.$is("Unresolved")), (link) => link.text),
    withoutDeclaration: A.map(A.filter(links, LinkResolution.$is("WithoutDeclaration")), (link) => link.text)
  }
}

const readFile = ({
  file,
  project,
  projectName,
  relative
}: {
  readonly file: SourceFile
  readonly project: Project
  readonly projectName: string
  readonly relative: (file: string) => string
}): FileReading => {
  const checker = project.getTypeChecker().compilerObject
  const readings = A.map(
    A.filter(
      A.flatten(A.fromIterable(file.getExportedDeclarations().values())),
      (declaration) => declaration.getSourceFile() === file
    ),
    (declaration) => {
      const withBlock = docBlockOf(declaration)
      const callSignatures = declaration.getType().getCallSignatures()
      const initializer = Node.isVariableDeclaration(declaration)
        ? O.fromUndefinedOr(declaration.getInitializer())
        : O.none()
      const dual = O.exists(
        initializer,
        (call) => Node.isCallExpression(call) && call.getExpression().getText() === "dual"
      )
      const signatureCount = callSignatures.length
      const tooFew =
        dual && signatureCount < 2
          ? O.fromUndefinedOr(declaration.getSymbol()).pipe(
              O.match({
                onNone: () => `?: ${signatureCount}`,
                onSome: (named) => `${named.getName()}: ${signatureCount}`
              }),
              O.some
            )
          : O.none()
      const signatureBlocks = A.filter(callSignatures, (signature) => {
        const declaration = signature.getDeclaration()
        return Node.isJSDocable(declaration) && A.isReadonlyArrayNonEmpty(declaration.getJsDocs())
      }).length
      return { withBlock, signatures: signatureCount, dual, tooFew, signatureBlocks }
    }
  )
  const links = readLinks({ file, checker, relative })
  const diagnostics = A.filter(
    [...file.getPreEmitDiagnostics()],
    (diagnostic) => diagnostic.getCategory() === ts.DiagnosticCategory.Error
  )
  return {
    file: relative(file.getFilePath()),
    project: projectName,
    exports: readings.length,
    exportsWithBlock: A.filter(readings, (one) => one.withBlock).length,
    multiSignatureExports: A.filter(readings, (one) => one.signatures > 1).length,
    dualExports: A.filter(readings, (one) => one.dual).length,
    dualExportsWithTwoSignatures: A.filter(readings, (one) => one.dual && one.signatures >= 2).length,
    dualsWithFewerSignatures: A.getSomes(A.map(readings, (one) => one.tooFew)),
    signatures: A.reduce(readings, 0, (total, one) => total + one.signatures),
    signaturesWithBlock: A.reduce(readings, 0, (total, one) => total + one.signatureBlocks),
    links: links.links,
    linksResolved: links.resolved,
    linksThroughAlias: links.throughAlias,
    linksDeclaredElsewhere: links.elsewhere,
    linksDeclaredInDependency: links.inDependency,
    linkTargets: links.targets,
    unresolvedLinks: links.unresolved,
    linksWithoutDeclaration: links.withoutDeclaration,
    errors: diagnostics.length,
    errorCodes: A.dedupe(A.map(diagnostics, (diagnostic) => diagnostic.getCode())),
    firstErrors: pipe(
      diagnostics,
      A.take(3),
      A.map((diagnostic) => {
        const message = Str.slice(ts.flattenDiagnosticMessageText(diagnostic.compilerObject.messageText, " "), 0, 240)
        return O.match(O.fromUndefinedOr(diagnostic.getLineNumber()), {
          onNone: () => `TS${diagnostic.getCode()} line 0: ${message}`,
          onSome: (line) => `TS${diagnostic.getCode()} line ${line}: ${message}`
        })
      })
    )
  }
}

type ScanEvent = Data.TaggedEnum<{
  readonly Project: {}
  readonly Read: { readonly reading: FileReading }
  readonly Failure: { readonly failure: FileFailure }
}>
const ScanEvent = Data.taggedEnum<ScanEvent>()

// One loaded project's pass over the files still waiting: each it holds is read, and leaves the waiting files.
function* readWithProject({
  project,
  projectName,
  waiting,
  relative
}: {
  readonly project: Project
  readonly projectName: string
  readonly waiting: HashMap.HashMap<string, string>
  readonly relative: (file: string) => string
}): Generator<ScanEvent, HashMap.HashMap<string, string>> {
  let left = waiting
  for (const [absolute, file] of HashMap.toEntries(waiting)) {
    const sourceFile = O.fromNullishOr(project.getSourceFile(absolute))
    if (O.isNone(sourceFile)) continue
    const reading = Result.try({
      try: () => readFile({ file: sourceFile.value, project, projectName, relative }),
      catch: (cause) => ({ file, reason: `read failed: ${Formatter.format(cause)}` })
    })
    yield Result.match(reading, {
      onSuccess: (read) => ScanEvent.Read({ reading: read }),
      onFailure: (failure) => ScanEvent.Failure({ failure })
    })
    left = HashMap.remove(left, absolute)
  }
  return left
}

// One project's turn: loaded from its configuration, or the failure to load it said, then its pass over the files.
function* scanProject({
  config,
  waiting,
  relative
}: {
  readonly config: string
  readonly waiting: HashMap.HashMap<string, string>
  readonly relative: (file: string) => string
}): Generator<ScanEvent, HashMap.HashMap<string, string>> {
  const loaded = Result.try({
    try: () => new Project({ tsConfigFilePath: config }),
    catch: (cause) => ({ file: relative(config), reason: `project did not load: ${Formatter.format(cause)}` })
  })
  if (Result.isFailure(loaded)) {
    yield ScanEvent.Failure({ failure: loaded.failure })
    return waiting
  }
  yield ScanEvent.Project()
  return yield* readWithProject({ project: loaded.success, projectName: relative(config), waiting, relative })
}

/** A file belongs to the first project in traversal order that can read it. */
function* examine({
  configs,
  files,
  relative
}: {
  readonly configs: ReadonlyArray<string>
  readonly files: HashMap.HashMap<string, string>
  readonly relative: (file: string) => string
}): Generator<ScanEvent> {
  let waiting = files
  for (const config of configs) {
    if (HashMap.isEmpty(waiting)) break
    waiting = yield* scanProject({ config, waiting, relative })
  }
  for (const [, file] of HashMap.toEntries(waiting)) {
    yield ScanEvent.Failure({ failure: { file, reason: "in no TypeScript project of its package" } })
  }
}

/** Run the probe over the repository at `root`. */
const probe = Effect.fn("TsMorphProbe.probe")(function* (
  root: string
): Effect.fn.Return<
  Omit<ProbeResult, "millis">,
  GitListFailed | PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const relative = (file: string) => path.relative(root, file)
  const manifests = yield* gitFiles({ root, pathspec: ["packages/**/vendor.json"] })
  const vendorFiles = yield* Effect.forEach(
    manifests,
    Effect.fnUntraced(function* (
      manifest: string
    ): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError | S.SchemaError> {
      const text = yield* fs.readFileString(path.join(root, manifest))
      const data = yield* decodeVendorFiles(text)
      return A.map(data.files, (entry) => path.join(path.dirname(manifest), entry.path))
    }),
    { concurrency: 1 }
  )
  const kit = A.flatten(vendorFiles)
  const packageFiles = yield* gitFiles({ root, pathspec: ["packages/**/package.json", "apps/**/package.json"] })
  const packages = yield* Effect.filter(A.sort(A.map(packageFiles, path.dirname), Order.String), (dir) =>
    fs.exists(path.join(root, dir, "tsconfig.json"))
  )
  const scanned = yield* Effect.forEach(
    packages,
    Effect.fnUntraced(function* (
      dir: string
    ): Effect.fn.Return<
      { readonly files: number; readonly events: ReadonlyArray<ScanEvent> },
      GitListFailed | PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
    > {
      const tracked = yield* gitFiles({ root, pathspec: [dir] })
      const own = A.filter(tracked, (file) => isOwnSource(file) && !A.contains(kit, file))
      // A file of a nested package belongs to that package, not to this one.
      const nested = A.filter(packages, (other) => other !== dir && Str.startsWith(`${dir}/`)(other))
      const mine = A.filter(own, (file) => !A.some(nested, (other) => Str.startsWith(`${other}/`)(file)))
      const configs = yield* projectConfigs(path.join(root, dir, "tsconfig.json"))
      const files = HashMap.fromIterable(A.map(mine, (file) => [path.join(root, file), file] as const))
      return { files: mine.length, events: A.fromIterable(examine({ configs, files, relative })) }
    }),
    { concurrency: 1 }
  )
  const events = A.flatMap(scanned, (one) => one.events)
  const versionText = yield* fs.readFileString(path.join(root, "node_modules/ts-morph/package.json"))
  const { version } = yield* S.decodeEffect(S.fromJsonString(S.Struct({ version: S.String })))(versionText)
  return {
    typescript: ts.version,
    tsMorph: version,
    packages: packages.length,
    projects: A.filter(events, ScanEvent.$is("Project")).length,
    files: A.reduce(scanned, 0, (total, one) => total + one.files),
    kitFilesLeftOut: kit.length,
    readings: A.map(A.filter(events, ScanEvent.$is("Read")), (event) => event.reading),
    failures: A.map(A.filter(events, ScanEvent.$is("Failure")), (event) => event.failure)
  }
})

/** The probe as an Effect, for the test. */
export const runProbe = Effect.fn("TsMorphProbe.runProbe")(function* (
  root: string
): Effect.fn.Return<
  ProbeResult,
  GitListFailed | PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const [elapsed, result] = yield* Effect.timed(probe(root))
  return { ...result, millis: Math.trunc(Duration.toMillis(elapsed)) }
})
