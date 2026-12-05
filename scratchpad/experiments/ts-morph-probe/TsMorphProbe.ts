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
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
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

/** A tsconfig and every tsconfig it references, depth first, each once. */
const projectConfigs = Effect.fn("TsMorphProbe.projectConfigs")(function* (
  first: string
): Effect.fn.Return<
  ReadonlyArray<string>,
  PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const pending = [first]
  const seen = new Set<string>()
  for (const configPath of pending) {
    if (seen.has(configPath) || !(yield* fs.exists(configPath))) continue
    seen.add(configPath)
    const text = yield* fs.readFileString(configPath)
    const parsed = ts.parseConfigFileTextToJson(configPath, text)
    if (O.isSome(O.fromUndefinedOr(parsed.error))) continue
    const config = yield* decodeProjectReferences(parsed.config)
    for (const reference of config.references) {
      const target = path.join(path.dirname(configPath), reference.path)
      pending.push(Str.endsWith(target, ".json") ? target : path.join(target, "tsconfig.json"))
    }
  }
  return A.fromIterable(seen)
})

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
  let links = 0
  let resolved = 0
  let throughAlias = 0
  let elsewhere = 0
  let inDependency = 0
  const targets: Array<LinkTarget> = []
  const unresolved: Array<string> = []
  const withoutDeclaration: Array<string> = []
  const here = file.getFilePath()
  const read = (name: ts.Node): void => {
    links += 1
    const text = name.getText()
    const symbol = O.fromUndefinedOr(checker.getSymbolAtLocation(name))
    if (O.isNone(symbol)) {
      unresolved.push(text)
      return
    }
    const isAlias = (symbol.value.flags & ts.SymbolFlags.Alias) !== 0
    const target = isAlias ? checker.getAliasedSymbol(symbol.value) : symbol.value
    const declaration = O.flatMap(O.fromUndefinedOr(target.getDeclarations()), A.head)
    if (O.isNone(declaration)) {
      withoutDeclaration.push(text)
      return
    }
    resolved += 1
    if (isAlias) throughAlias += 1
    const declaredIn = declaration.value.getSourceFile().fileName
    if (/(^|\/)node_modules\//.test(relative(declaredIn))) inDependency += 1
    else if (declaredIn !== here) elsewhere += 1
    targets.push({ name: text, declaredIn: relative(declaredIn) })
  }
  const visit = (node: ts.Node): void => {
    if (ts.isJSDocSeeTag(node)) {
      const reference = O.fromUndefinedOr(node.name)
      if (O.isSome(reference)) read(reference.value.name)
    }
    if (ts.isJSDocLinkLike(node)) {
      const name = O.fromUndefinedOr(node.name)
      if (O.isSome(name)) read(name.value)
    }
    // The TypeScript walker omits attached blocks. Only visit the ones owned by this node.
    for (const doc of ts.getJSDocCommentsAndTags(node)) {
      if (ts.isJSDoc(doc) && doc.parent === node) visit(doc)
    }
    ts.forEachChild(node, visit)
  }
  visit(file.compilerNode)
  return { links, resolved, throughAlias, elsewhere, inDependency, targets, unresolved, withoutDeclaration }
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
  let exports = 0
  let exportsWithBlock = 0
  let multiSignatureExports = 0
  let signatures = 0
  let signaturesWithBlock = 0
  let dualExports = 0
  let dualExportsWithTwoSignatures = 0
  const dualsWithFewerSignatures: Array<string> = []
  for (const [, declarations] of file.getExportedDeclarations()) {
    for (const declaration of declarations) {
      if (declaration.getSourceFile() !== file) continue
      exports += 1
      if (docBlockOf(declaration)) exportsWithBlock += 1
      const callSignatures = declaration.getType().getCallSignatures()
      const initializer = Node.isVariableDeclaration(declaration)
        ? O.fromUndefinedOr(declaration.getInitializer())
        : O.none()
      if (O.exists(initializer, (call) => Node.isCallExpression(call) && call.getExpression().getText() === "dual")) {
        dualExports += 1
        if (callSignatures.length >= 2) dualExportsWithTwoSignatures += 1
        else {
          const symbol = O.fromUndefinedOr(declaration.getSymbol())
          dualsWithFewerSignatures.push(
            O.match(symbol, {
              onNone: () => `?: ${callSignatures.length}`,
              onSome: (named) => `${named.getName()}: ${callSignatures.length}`
            })
          )
        }
      }
      if (callSignatures.length > 1) multiSignatureExports += 1
      if (A.isReadonlyArrayNonEmpty(callSignatures)) {
        signatures += callSignatures.length
        for (const signature of callSignatures) {
          const signatureDeclaration = signature.getDeclaration()
          if (Node.isJSDocable(signatureDeclaration) && A.isReadonlyArrayNonEmpty(signatureDeclaration.getJsDocs())) {
            signaturesWithBlock += 1
          }
        }
      }
    }
  }
  const links = readLinks({ file, checker, relative })
  const diagnostics = A.filter(
    [...file.getPreEmitDiagnostics()],
    (diagnostic) => diagnostic.getCategory() === ts.DiagnosticCategory.Error
  )
  return {
    file: relative(file.getFilePath()),
    project: projectName,
    exports,
    exportsWithBlock,
    multiSignatureExports,
    dualExports,
    dualExportsWithTwoSignatures,
    dualsWithFewerSignatures,
    signatures,
    signaturesWithBlock,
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
  const readings: Array<FileReading> = []
  const failures: Array<FileFailure> = []
  let projects = 0
  let files = 0
  for (const dir of packages) {
    const tracked = yield* gitFiles({ root, pathspec: [dir] })
    const own = A.filter(tracked, (file) => isOwnSource(file) && !A.contains(kit, file))
    // A file of a nested package belongs to that package, not to this one.
    const nested = A.filter(packages, (other) => other !== dir && Str.startsWith(`${dir}/`)(other))
    const mine = A.filter(own, (file) => !A.some(nested, (other) => Str.startsWith(`${other}/`)(file)))
    files += mine.length
    let waiting = HashMap.fromIterable(A.map(mine, (file) => [path.join(root, file), file] as const))
    for (const config of yield* projectConfigs(path.join(root, dir, "tsconfig.json"))) {
      if (HashMap.isEmpty(waiting)) break
      const loaded = Result.try({
        try: () => new Project({ tsConfigFilePath: config }),
        catch: (cause) => ({ file: relative(config), reason: `project did not load: ${Formatter.format(cause)}` })
      })
      if (Result.isFailure(loaded)) {
        failures.push(loaded.failure)
        continue
      }
      const project = loaded.success
      projects += 1
      const projectName = relative(config)
      for (const [absolute, file] of HashMap.toEntries(waiting)) {
        const sourceFile = O.fromNullishOr(project.getSourceFile(absolute))
        if (O.isNone(sourceFile)) continue
        const reading = Result.try({
          try: () => readFile({ file: sourceFile.value, project, projectName, relative }),
          catch: (cause) => ({ file, reason: `read failed: ${Formatter.format(cause)}` })
        })
        if (Result.isSuccess(reading)) readings.push(reading.success)
        else failures.push(reading.failure)
        waiting = HashMap.remove(waiting, absolute)
      }
    }
    for (const [, file] of HashMap.toEntries(waiting)) {
      failures.push({ file, reason: "in no TypeScript project of its package" })
    }
  }
  const versionText = yield* fs.readFileString(path.join(root, "node_modules/ts-morph/package.json"))
  const { version } = yield* S.decodeEffect(S.fromJsonString(S.Struct({ version: S.String })))(versionText)
  return {
    typescript: ts.version,
    tsMorph: version,
    packages: packages.length,
    projects,
    files,
    kitFilesLeftOut: kit.length,
    readings,
    failures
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
