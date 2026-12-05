/**
 * ts-morph-probe: can ts-morph 28, which bundles TypeScript 6, read this TypeScript 7 workspace? For every own source
 * file of every package under `packages/` and `apps/` (the kit's hashed files left out) it loads the package's
 * TypeScript project and reads the exports, their doc blocks, the call signatures of each (a dual's overloads and the
 * blocks on them) and the declaration each `{@link X}` resolves to (through an import alias when the name is
 * imported), and it counts the type-checker's errors on the file.
 */
import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as PathFilter from "effect/PathFilter"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Node as MorphNode, SourceFile } from "ts-morph"
import { Node, Project, ts } from "ts-morph"

import { dirname, join, relative } from "@beep/utils/Path"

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

/** The packages under `packages/` and `apps/`: every folder with a `package.json` and a `tsconfig.json`. */
const packageDirs = (root: string, files: ReadonlyArray<string>): ReadonlyArray<string> =>
  pipe(
    A.filter(files, (file) => /^(packages|apps)\/.+\/package\.json$/.test(file)),
    A.map(dirname),
    A.filter((dir) => ts.sys.fileExists(join(root, dir, "tsconfig.json"))),
    A.sort((a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0))
  )

const vendorManifest = S.Struct({
  files: S.Struct({ path: S.String }).pipe(S.Array, S.optionalKey)
}).pipe(S.fromJsonString, S.decodeEffect)
const packageVersion = S.Struct({ version: S.String }).pipe(S.fromJsonString, S.decodeEffect)

const kitFiles = (root: string, files: ReadonlyArray<string>) =>
  Effect.forEach(
    A.filter(files, (file) => /^packages\/.+\/vendor\.json$/.test(file)),
    (manifest: string) =>
      vendorManifest(ts.sys.readFile(join(root, manifest)) ?? "").pipe(
        Effect.map((parsed) => A.map(parsed.files ?? [], (entry) => join(dirname(manifest), entry.path)))
      ),
    { concurrency: 1 }
  ).pipe(Effect.map(A.flatten))

interface TsConfigShape {
  readonly references?: ReadonlyArray<{ readonly path: string }>
}

/** A tsconfig and every tsconfig it references, depth first, each once. */
const projectConfigs = (configPath: string): Iterable<string> => {
  let seen = HashSet.empty<string>()
  function* walk(configPath: string): Generator<string> {
    if (HashSet.has(seen, configPath) || !ts.sys.fileExists(configPath)) return
    seen = HashSet.add(seen, configPath)
    const text = ts.sys.readFile(configPath) ?? ""
    const parsed = ts.parseConfigFileTextToJson(configPath, text)
    const config: TsConfigShape = parsed.config ?? {}
    yield configPath
    for (const reference of config.references ?? []) {
      const target = join(dirname(configPath), reference.path)
      yield* walk(Str.endsWith(".json")(target) ? target : join(target, "tsconfig.json"))
    }
  }
  // Resolve the config graph before loading any projects.
  return A.fromIterable(walk(configPath))
}

const docBlockOf = (node: MorphNode): boolean => {
  const holder = Node.isVariableDeclaration(node) ? node.getVariableStatement() : node
  return holder !== undefined && Node.isJSDocable(holder) && holder.getJsDocs().length > 0
}

const linkKinds = [ts.SyntaxKind.JSDocLink, ts.SyntaxKind.JSDocLinkCode, ts.SyntaxKind.JSDocLinkPlain]

interface LinkReading {
  links: number
  resolved: number
  throughAlias: number
  elsewhere: number
  inDependency: number
  targets: Array<LinkTarget>
  unresolved: Array<string>
  withoutDeclaration: Array<string>
}

/**
 * Every `{@link X}` in the file's doc blocks and every `@see` name, read to the declaration the name means. The symbol
 * at a link's name is, for an imported name, the import alias in this file; `getAliasedSymbol` follows it to the
 * declaration, which is what the model's `DocLinkSymbol` records.
 */
const readLinks = (file: SourceFile, checker: ts.TypeChecker, root: string): LinkReading => {
  const here = file.getFilePath()
  const read = (name: ts.Node) => {
    const text = name.getText()
    const symbol = checker.getSymbolAtLocation(name)
    if (symbol === undefined) return { kind: "Unresolved", text } as const
    const isAlias = (symbol.flags & ts.SymbolFlags.Alias) !== 0
    const target = isAlias ? checker.getAliasedSymbol(symbol) : symbol
    const declaration = (target.getDeclarations() ?? [])[0]
    if (declaration === undefined) return { kind: "WithoutDeclaration", text } as const
    const declaredIn = declaration.getSourceFile().fileName
    const path = relative(root, declaredIn)
    const inDependency = /(^|\/)node_modules\//.test(path)
    return {
      kind: "Resolved",
      target: { name: text, declaredIn: path },
      isAlias,
      inDependency,
      elsewhere: !inDependency && declaredIn !== here
    } as const
  }
  let names = Chunk.empty<ts.Node>()
  const visit = (node: ts.Node): void => {
    if (node.kind === ts.SyntaxKind.JSDocSeeTag) {
      const reference = (node as ts.JSDocSeeTag).name
      if (reference !== undefined) names = Chunk.append(names, reference.name)
    }
    if (linkKinds.includes(node.kind)) {
      const link = node as ts.JSDocLink
      if (link.name !== undefined) names = Chunk.append(names, link.name)
    }
    // A doc block's nodes are reached through `jsDoc`, which `forEachChild` does not walk.
    const docs = (node as { jsDoc?: ReadonlyArray<ts.Node> }).jsDoc
    if (docs !== undefined) for (const doc of docs) visit(doc)
    ts.forEachChild(node, visit)
  }
  visit(file.compilerNode)
  const links = names.pipe(Chunk.toReadonlyArray, A.map(read))
  const resolved = A.filter(links, (link) => link.kind === "Resolved")
  return {
    links: links.length,
    resolved: resolved.length,
    throughAlias: A.filter(resolved, (link) => link.isAlias).length,
    inDependency: A.filter(resolved, (link) => link.inDependency).length,
    elsewhere: A.filter(resolved, (link) => link.elsewhere).length,
    targets: A.map(resolved, (link) => link.target),
    unresolved: A.map(
      A.filter(links, (link) => link.kind === "Unresolved"),
      (link) => link.text
    ),
    withoutDeclaration: A.map(
      A.filter(links, (link) => link.kind === "WithoutDeclaration"),
      (link) => link.text
    )
  }
}

const readFile = (file: SourceFile, project: Project, projectName: string, root: string): FileReading => {
  const checker = project.getTypeChecker().compilerObject
  const readings = A.map(
    A.filter(
      A.flatten(A.fromIterable(file.getExportedDeclarations().values())),
      (declaration) => declaration.getSourceFile() === file
    ),
    (declaration) => {
      const withBlock = docBlockOf(declaration)
      const callSignatures = declaration.getType().getCallSignatures()
      const initializer = Node.isVariableDeclaration(declaration) ? declaration.getInitializer() : undefined
      const dual =
        initializer !== undefined &&
        Node.isCallExpression(initializer) &&
        initializer.getExpression().getText() === "dual"
      const tooFew =
        dual && callSignatures.length < 2
          ? O.some(`${declaration.getSymbol()?.getName() ?? "?"}: ${callSignatures.length}`)
          : O.none()
      const signatureBlocks = A.filter(callSignatures, (signature) => {
        const declaration = signature.getDeclaration()
        return Node.isJSDocable(declaration) && declaration.getJsDocs().length > 0
      }).length
      return { withBlock, signatures: callSignatures.length, dual, tooFew, signatureBlocks }
    }
  )
  const links = readLinks(file, checker, root)
  const diagnostics = A.filter(
    [...file.getPreEmitDiagnostics()],
    (diagnostic) => diagnostic.getCategory() === ts.DiagnosticCategory.Error
  )
  return {
    file: relative(root, file.getFilePath()),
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
      A.map(
        (diagnostic) =>
          `TS${diagnostic.getCode()} line ${diagnostic.getLineNumber() ?? 0}: ${Str.slice(ts.flattenDiagnosticMessageText(diagnostic.getMessageText() as string | ts.DiagnosticMessageChain, " "), 0, 240)}`
      )
    )
  }
}

/** Run the probe over the repository at `root`. */
const probe = (
  root: string,
  tracked: ReadonlyArray<string>,
  kit: ReadonlyArray<string>,
  tsMorph: string
): Omit<ProbeResult, "millis"> => {
  const packages = packageDirs(root, tracked)
  const scanned = A.map(packages, (dir) => {
    const own = A.filter(tracked, (file) => Str.startsWith(dir + "/")(file) && isOwnSource(file) && !kit.includes(file))
    // A file of a nested package belongs to that package, not to this one.
    const nested = A.filter(packages, (other) => other !== dir && Str.startsWith(`${dir}/`)(other))
    const mine = A.filter(own, (file) => !A.some(nested, (other) => Str.startsWith(`${other}/`)(file)))
    function* examine(): Generator<
      | { readonly kind: "Project" }
      | { readonly kind: "Read"; readonly reading: FileReading }
      | { readonly kind: "Failure"; readonly failure: FileFailure }
    > {
      let waiting = HashMap.fromIterable(A.map(mine, (file) => [join(root, file), file] as const))
      for (const config of projectConfigs(join(root, dir, "tsconfig.json"))) {
        if (HashMap.isEmpty(waiting)) break
        let project: Project
        try {
          project = new Project({ tsConfigFilePath: config })
        } catch (cause) {
          yield {
            kind: "Failure",
            failure: { file: relative(root, config), reason: `project did not load: ${String(cause)}` }
          }
          continue
        }
        yield { kind: "Project" }
        const projectName = relative(root, config)
        for (const [absolute, file] of HashMap.toEntries(waiting)) {
          const sourceFile = O.fromNullishOr(project.getSourceFile(absolute))
          if (O.isNone(sourceFile)) continue
          try {
            yield { kind: "Read", reading: readFile(sourceFile.value, project, projectName, root) }
          } catch (cause) {
            yield { kind: "Failure", failure: { file, reason: `read failed: ${String(cause)}` } }
          }
          waiting = HashMap.remove(waiting, absolute)
        }
      }
      for (const [, file] of HashMap.toEntries(waiting)) {
        yield { kind: "Failure", failure: { file, reason: "in no TypeScript project of its package" } }
      }
    }
    return { files: mine.length, events: A.fromIterable(examine()) }
  })
  const events = A.flatMap(scanned, (one) => one.events)
  return {
    typescript: ts.version,
    tsMorph,
    packages: packages.length,
    projects: A.filter(events, (event) => event.kind === "Project").length,
    files: A.reduce(scanned, 0, (total, one) => total + one.files),
    kitFilesLeftOut: kit.length,
    readings: A.map(
      A.filter(events, (event) => event.kind === "Read"),
      (event) => event.reading
    ),
    failures: A.map(
      A.filter(events, (event) => event.kind === "Failure"),
      (event) => event.failure
    )
  }
}

/** The probe as an Effect, for the test. */
export const runProbe = Effect.fn("TsMorphProbe.runProbe")(function* (root: string) {
  const [elapsed, result] = yield* Effect.gen(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const listed = yield* spawner.string(ChildProcess.make("git", ["-C", root, "ls-files", "-z"]))
    const tracked = Str.split(listed, "\0")
    const kit = yield* kitFiles(root, tracked)
    const manifest = yield* packageVersion(ts.sys.readFile(join(root, "node_modules/ts-morph/package.json")) ?? "")
    return probe(root, tracked, kit, manifest.version)
  }).pipe(Effect.timed)
  return { ...result, millis: Math.trunc(Duration.toMillis(elapsed)) }
})
