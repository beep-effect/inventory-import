/**
 * Read the review population from Git and the checked declarations from package programs.
 * Write one deterministic report only after every selected path has been accounted for.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { ts } from "ts-morph"

import type { DocApi, DocLink } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution } from "@beep/doc-model/DocModel.schema"
import { UnknownValue } from "@beep/schema/Wire"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"
import { shapesLeftOut } from "../Laws/Shapes.check.ts"
import { isSourceModule } from "../Laws/internal/idiomsCode.ts"
import { hashedKitFiles } from "../Laws/internal/kit.ts"
import { companionInventory } from "./DocCompanions.rules.ts"
import type { DocPackage } from "./DocExtract.service.ts"
import { DocExtractor, inventorySession } from "./DocExtract.service.ts"
import { exclusion, inventoryOwner, inventoryProblems, isInventoryFile, reviewBlocks } from "./DocInventory.rules.ts"
import { linkResolver } from "./DocLinks.rules.ts"
import type { NavigationReading } from "./DocSource.rules.ts"
import { moduleOf, readNavigation, readSource } from "./DocSource.rules.ts"

const encode = UnknownValue.FromJson.encodeEffect
const refuse = (path: string) => (message: string) => RepoError.make({ path, message })

const gitFiles = Effect.fn("Docs.inventoryFiles")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const git = yield* repo.run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate"])
  if (git.code !== 0) return yield* refuse("git ls-files")(git.stderr)
  const entries = yield* readEntries(git.stdout)
  return A.sort(A.filter(entries, isInventoryFile), Order.String)
})

type Compile = Effect.Success<ReturnType<typeof inventorySession>>

const compiler = Effect.fn("Docs.inventoryCompiler")(function* (input: {
  readonly compile: Compile
  readonly dir: string
  readonly files: ReadonlyArray<string>
}): Effect.fn.Return<ts.Program, RepoError, Repo> {
  const repo = yield* Repo
  const folder = repo.join(repo.root, input.dir)
  const tests = repo.join(folder, "tsconfig.test.json")
  const config =
    input.dir === "."
      ? repo.join(repo.root, "tsconfig.config.json")
      : (yield* repo.exists(tests))
        ? tests
        : repo.join(folder, "tsconfig.json")
  if (!(yield* repo.exists(config))) return yield* refuse(config)("Cannot read the compiler configuration.")
  const program = input.compile({ config, roots: A.map(input.files, (file) => repo.join(repo.root, file)) })
  // TypeScript searches ancestor node_modules folders when a local dependency is
  // absent. Never use declarations from a surrounding checkout as evidence.
  const outside = A.findFirst(
    program.getSourceFiles(),
    (source) => !program.isSourceFileDefaultLibrary(source) && !Str.startsWith(`${repo.root}/`)(source.fileName)
  )
  if (O.isSome(outside)) return yield* refuse(config)(`Compiler input outside the workspace: ${outside.value.fileName}`)
  return program
})

interface Group {
  readonly compile: Compile
  readonly dir: string
  readonly files: ReadonlyArray<string>
  readonly review: boolean
  readonly navigation: boolean
  readonly checkLinks: HashSet.HashSet<string>
  readonly changed: HashSet.HashSet<string>
  readonly pkg: O.Option<DocPackage>
}

// Keep the defining spans of re-exports, including names forwarded by wildcard barrels.
const forwarded = (checker: ts.TypeChecker) => (root: string) => (source: ts.SourceFile) => {
  const symbol = checker.getSymbolAtLocation(source)
  if (symbol === undefined) return []
  return A.flatMap(checker.getExportsOfModule(symbol), (item) => {
    const alias = (item.flags & ts.SymbolFlags.Alias) !== 0
    const target = alias ? checker.getAliasedSymbol(item) : item
    const declarations = A.flatMap(target.declarations ?? [], (node) => {
      const file = node.getSourceFile()
      if (!alias && file === source) return []
      if (!Str.startsWith(`${root}/`)(file.fileName) || Str.includes("/node_modules/")(file.fileName)) return []
      return [{ file: Str.slice(root.length + 1)(file.fileName), range: [node.getStart(), node.end] }]
    })
    return A.isReadonlyArrayEmpty(declarations) ? [] : [{ name: item.name, declarations }]
  })
}

const moduleReferences = (source: ts.SourceFile) => {
  const references = MutableHashMap.empty<number, ts.Expression>()
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier !== undefined) MutableHashMap.set(references, node.pos, node.moduleSpecifier)
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      MutableHashMap.set(references, node.pos, node.argument.literal)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return references.pipe(MutableHashMap.values, A.fromIterable)
}

const dependencies = (checker: ts.TypeChecker) => (source: ts.SourceFile) =>
  A.flatMap(moduleReferences(source), (specifier) => {
    const symbol = checker.getSymbolAtLocation(specifier)
    return A.map(symbol?.declarations ?? [], (declaration) => ({
      target: declaration.getSourceFile().fileName,
      reader: source.fileName
    }))
  })

// Follow reverse edges only within this owner. A visited file never re-enters the
// frontier, even when a barrel exports the schema that imports it.
const affectedReaders =
  (checker: ts.TypeChecker) => (changed: HashSet.HashSet<string>) => (read: ReadonlyArray<Reading>) => {
    if (HashSet.size(changed) === 0) return changed
    const readers = A.groupBy(
      A.flatMap(read, ({ sourceFile }) => dependencies(checker)(sourceFile)),
      (edge) => edge.target
    )
    let seen = changed
    let frontier = A.fromIterable(changed)
    while (A.isArrayNonEmpty(frontier)) {
      const next = A.flatMap(frontier, (file) => A.map(readers[file] ?? [], (edge) => edge.reader))
      frontier = A.dedupe(A.filter(next, (file) => !HashSet.has(seen, file)))
      seen = HashSet.union(seen, HashSet.fromIterable(frontier))
    }
    return seen
  }

// Workspace lookup can find an export in a sibling module even when its name is out of scope here.
const linkedName = (node: ts.Node) => {
  if (ts.isJSDocSeeTag(node)) return node.name?.name
  return ts.isJSDocLinkLike(node) ? node.name : undefined
}

const missingSymbols = (input: {
  readonly source: ts.SourceFile
  readonly checker: ts.TypeChecker
  readonly selected: boolean
}) => {
  const { source, checker, selected } = input
  const missing = A.empty<{ readonly offset: number; readonly name: string }>()
  if (!selected) return missing
  const declared = (name: ts.Node) => {
    const symbol = checker.getSymbolAtLocation(name)
    if (symbol === undefined) return false
    const target = (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol
    return A.isReadonlyArrayNonEmpty(target.getDeclarations() ?? [])
  }
  const visit = (node: ts.Node): void => {
    const name = linkedName(node)
    if (name !== undefined && !declared(name))
      missing.push({ offset: name.getStart(source), name: name.getText(source) })
    for (const doc of ts.getJSDocCommentsAndTags(node)) {
      if (ts.isJSDoc(doc) && doc.parent === node) visit(doc)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return missing
}

interface Reading extends NavigationReading {
  readonly file: string
  readonly sourceFile: ts.SourceFile
  readonly unresolved: ReturnType<typeof missingSymbols>
  readonly moduleName: string
  readonly required: boolean
  readonly blocks: ReturnType<typeof reviewBlocks>["blocks"]
  readonly forwards: ReturnType<ReturnType<ReturnType<typeof forwarded>>>
}

interface Batch extends ReturnType<typeof companionInventory> {
  readonly files: ReadonlyArray<
    Omit<Reading, "sourceFile" | "tie"> & {
      readonly owner: string
      readonly source: string
      readonly affected: boolean
      readonly imports: ReadonlyArray<string>
    }
  >
}

// Only the first link of a see tag can supply a direction, so an endpoint needs no other one tied.
const tieLeading = (endpoints: HashSet.HashSet<string>) => (read: NavigationReading) => {
  const tie = (tag: DocApi.Encoded["see"][number]) => ({
    ...tag,
    links: A.map(tag.links, (link, index) => (index === 0 ? read.tie(link) : link))
  })
  return A.map(read.apis, (api) => (HashSet.has(endpoints, api.id) ? { ...api, see: A.map(api.see, tie) } : api))
}

const readGroup = Effect.fn("Docs.inventoryGroup")(function* (group: Group): Effect.fn.Return<Batch, RepoError, Repo> {
  const repo = yield* Repo
  const program = yield* compiler(group)
  const checker = program.getTypeChecker()
  // A full reading ties every link as it goes, so none is left to tie.
  const readRecords = group.navigation
    ? readNavigation
    : (input: Parameters<typeof readNavigation>[0]): NavigationReading => ({
        ...readSource({ ...input, signatures: "Overloads" }),
        tie: identity
      })
  const read = yield* Effect.forEach(
    group.files,
    Effect.fnUntraced(function* (file): Effect.fn.Return<Reading, RepoError> {
      const sourceFile = program.getSourceFile(repo.join(repo.root, file))
      if (sourceFile === undefined) return yield* refuse(file)("No readable source in the compiler program.")
      const failure = A.head(program.getSyntacticDiagnostics(sourceFile))
      if (O.isSome(failure)) return yield* refuse(file)(ts.flattenDiagnosticMessageText(failure.value.messageText, " "))
      const reference = O.filter(group.pkg, (pkg) => A.contains(pkg.files, file))
      const named = O.match(reference, {
        onNone: () => ({ moduleName: `review/${file}`, exported: false }),
        onSome: (pkg) =>
          moduleOf({ packageName: pkg.name, exports: pkg.exports, underSrc: Str.slice(`${pkg.dir}/src/`.length)(file) })
      })
      const context = { ...named, root: repo.root, file, checker, program }
      const { apis, module, tie } = readRecords({ context, sourceFile })
      const { blocks, errors } = group.review
        ? reviewBlocks({ source: sourceFile, checker, file, apis })
        : { blocks: [], errors: [] }
      if (A.isReadonlyArrayNonEmpty(errors)) return yield* refuse(file)(A.join(errors, "\n"))
      return {
        forwards:
          group.review || HashSet.has(group.changed, sourceFile.fileName)
            ? forwarded(checker)(repo.root)(sourceFile)
            : [],
        sourceFile,
        unresolved: missingSymbols({ source: sourceFile, checker, selected: HashSet.has(group.checkLinks, file) }),
        apis,
        tie,
        file,
        module,
        blocks,
        moduleName: named.moduleName,
        required: O.isSome(reference)
      }
    }),
    { concurrency: 1 }
  )
  const affected = affectedReaders(checker)(group.changed)(read)
  const companions = companionInventory({ checker, sources: read })
  const tied = tieLeading(HashSet.fromIterable(A.map(companions.directions, ([from]) => from)))
  return {
    directions: companions.directions,
    diagnostics: A.map(companions.diagnostics, (item) => ({ ...item, file: repo.relative(item.file, repo.root) })),
    files: A.map(read, ({ sourceFile, tie, ...entry }) => ({
      ...entry,
      apis: tied({ ...entry, tie }),
      source: group.review ? sourceFile.text : "",
      imports: group.review
        ? A.map(dependencies(checker)(sourceFile), ({ target }) => repo.relative(target, repo.root))
        : [],
      owner: group.dir,
      affected: HashSet.has(affected, sourceFile.fileName)
    }))
  }
})

// A barrel may see a foreign schema without owning its records. Only the exact
// declaration in the defining program can settle that diagnostic.
const reconcile = (batches: ReadonlyArray<Batch>): ReadonlyArray<Batch> => {
  const required = A.groupBy(
    A.flatMap(batches, (batch) => batch.directions),
    ([from]) => from
  )
  const paired = HashSet.fromIterable(
    A.flatMap(batches, (batch) =>
      A.flatMap(batch.files, ({ file, apis }) =>
        A.flatMap(apis, ({ id, source: { range } }) =>
          A.length(required[id] ?? []) === 1 ? [`${file}:${range[0]}:${range[1]}`] : []
        )
      )
    )
  )
  return A.map(batches, (batch) => ({
    ...batch,
    diagnostics: A.filter(
      batch.diagnostics,
      ({ code, file, range }) => code !== "companion-record" || !HashSet.has(paired, `${file}:${range[0]}:${range[1]}`)
    )
  }))
}

const reportOf = (batches: ReadonlyArray<Batch>) => {
  const files = A.sort(
    A.flatMap(batches, (batch) => batch.files),
    Order.mapInput(Order.String, (item: Batch["files"][number]) => item.file)
  )
  const apis = A.flatMap(files, (file) => file.apis)
  const resolve = linkResolver(apis)
  const required = A.groupBy(
    A.flatMap(batches, (batch) => batch.directions),
    ([from]) => from
  )
  const records = A.map(files, ({ file, owner, moduleName, required: inModel, module, blocks, forwards, apis }) => {
    const linksOf =
      (place: { readonly moduleName: string; readonly namespacePath: ReadonlyArray<string> }) =>
      (link: DocLink.Encoded) => ({ target: link.target, range: link.range, resolution: resolve(place)(link) })
    const here = linksOf({ moduleName, namespacePath: [] })
    return {
      file,
      owner,
      moduleName,
      inModel,
      forwards,
      blocks,
      header: A.some(blocks, (block) => Str.Equivalence(block.kind, "Header"))
        ? "Present"
        : isSourceModule(file) && !A.some(shapesLeftOut, (prefix) => Str.startsWith(prefix)(file))
          ? "Required"
          : "Exempt",
      links: A.map(
        [...module.links, ...(module.signatureLinks ?? []), ...A.flatMap(module.see, (tag) => tag.links)],
        here
      ),
      exports: A.map(apis, (api) => {
        const read = linksOf(api)
        const see = A.map(
          A.flatMap(api.see, (tag) => tag.links),
          read
        )
        const expected = A.map(required[api.id] ?? [], ([, target]) => target)
        const missing = A.filter(
          expected,
          (target) =>
            !A.some(
              see,
              ({ resolution }) => DocLinkResolution.guards.Resolved(resolution) && resolution.apiId === target
            )
        )
        return {
          id: api.id,
          range: api.source.range,
          block: api.description.lead !== null ? "Present" : inModel ? "Required" : "Exempt",
          twins: A.map(api.twins, (twin) => ({ range: twin.source.range, block: "Exempt" })),
          overloads: A.map(api.overloads, (item) => item.range),
          inline: A.map(api.links, read),
          see,
          expected,
          missing
        }
      })
    }
  })
  const diagnostics = A.flatMap(batches, (batch) => batch.diagnostics)
  return { files: records, diagnostics }
}

interface Population {
  readonly batches: ReadonlyArray<Batch>
  readonly files: ReadonlyArray<string>
  readonly excluded: ReadonlyArray<{ readonly file: string; readonly owner: string; readonly reason: string }>
  readonly model: ReadonlyArray<string>
  readonly selected: O.Option<DocPackage>
}

const population = Effect.fn("Docs.population")(function* (input: {
  readonly asked: O.Option<string>
  readonly changed: O.Option<ReadonlyArray<string>>
  readonly review: boolean
  readonly checkLinks?: HashSet.HashSet<string>
  readonly compile?: Compile
}): Effect.fn.Return<Population, RepoError, Repo | DocExtractor | Scope.Scope> {
  const repo = yield* Repo
  const { asked, changed, review } = input
  const packages = yield* (yield* DocExtractor).packages
  const workspaces = yield* repo.workspaces
  const folders = A.dedupe([
    ...A.map(packages, (pkg) => pkg.dir),
    ...A.map(workspaces, (ws) => repo.relative(ws.dir, repo.root))
  ])
  const owner = inventoryOwner(folders)
  const selected = O.flatMap(asked, (name) => A.findFirst(packages, (pkg) => pkg.dir === name || pkg.name === name))
  if (O.isSome(asked) && O.isNone(selected)) return yield* refuse(asked.value)("Unknown documentation package.")
  const listed = yield* gitFiles()
  const files = A.filter(listed, (file) => O.isNone(selected) || owner(file) === selected.value.dir)
  const kit = yield* hashedKitFiles()
  const skip = exclusion(HashSet.fromIterable(kit))
  const excluded = A.flatMap(files, (file) =>
    skip(file).pipe(
      O.map((reason) => ({ file, owner: owner(file), reason })),
      O.toArray
    )
  )
  const groups = A.groupBy(
    A.filter(files, (file) => O.isNone(skip(file))),
    owner
  )
  const owners = O.map(changed, (paths) => HashSet.fromIterable(A.map(paths, owner)))
  const pathsChanged = changed.pipe(
    O.getOrElse(A.empty<string>),
    A.map((file) => repo.join(repo.root, file)),
    HashSet.fromIterable
  )
  // No compiler or source node escapes this scan. Only the reconciled records cross the tree boundary.
  const compile = input.compile ?? (yield* inventorySession({ root: repo.root }))
  const batches = yield* Effect.forEach(
    A.filterMap(
      A.filter(R.keys(groups), (dir) => O.isNone(owners) || HashSet.has(owners.value, dir)),
      Filter.fromPredicateOption((dir) => O.map(R.get(groups, dir), (paths) => [dir, paths] as const))
    ),
    ([dir, paths]) =>
      readGroup({
        compile,
        review,
        navigation: !review && O.isNone(changed),
        checkLinks: input.checkLinks ?? HashSet.empty<string>(),
        changed: pathsChanged,
        dir,
        files: paths,
        pkg: A.findFirst(packages, (pkg) => pkg.dir === dir)
      }),
    { concurrency: 1 }
  )
  const model = A.flatMap(packages, (pkg) => (O.isNone(selected) || pkg.dir === selected.value.dir ? pkg.files : []))
  return {
    batches: reconcile(batches),
    files,
    excluded,
    model: A.filter(model, (file) => O.isNone(skip(file))),
    selected
  }
}, Effect.scoped)

/**
 * Read fresh declaration and target indexes for changed owners or the whole workspace.
 * Skip the physical block audit and leave the review report untouched.
 *
 * **Details**
 *
 * The whole workspace holds every record a link can name, so only the links that can supply a companion
 * direction are tied to their declarations. A scan of changed owners ties them all, to tell which records
 * it lacks.
 *
 * @category programs
 */
export const companionBatchesWith = (input: {
  readonly changed: O.Option<ReadonlyArray<string>>
  readonly compile?: Compile
}) => Effect.map(population({ asked: O.none(), ...input, review: false }), (data) => data.batches)

/**
 * Scan the workspace with a fresh compiler session for this tree only.
 *
 * @category programs
 */
export const companionBatches = (changed: O.Option<ReadonlyArray<string>>) => companionBatchesWith({ changed })

/**
 * Reconcile the complete Git partition before either a review or a report can use it.
 *
 * @category programs
 */
export const reviewInventory = Effect.fn("Docs.reviewInventory")(function* (input: {
  readonly asked: O.Option<string>
  readonly checkFiles?: ReadonlyArray<string>
}): Effect.fn.Return<
  {
    readonly report: ReturnType<typeof reportOf> & Pick<Population, "excluded">
    readonly selected: Population["selected"]
    readonly unresolved: R.ReadonlyRecord<string, ReturnType<typeof missingSymbols>>
    readonly sources: R.ReadonlyRecord<string, string>
    readonly imports: R.ReadonlyRecord<string, ReadonlyArray<string>>
  },
  RepoError,
  Repo | DocExtractor
> {
  const { batches, files, excluded, model, selected } = yield* population({
    asked: input.asked,
    changed: O.none(),
    review: true,
    checkLinks: HashSet.fromIterable(input.checkFiles ?? [])
  })
  const report = reportOf(batches)
  const problems = [
    ...inventoryProblems({ listed: files, entries: [...report.files, ...excluded] }),
    ...inventoryProblems({
      listed: model,
      entries: A.filter(report.files, (entry) => entry.inModel)
    })
  ]
  if (A.isReadonlyArrayNonEmpty(problems)) return yield* refuse("link-inventory")(A.join(problems, "\n"))
  const entries = A.flatMap(batches, (batch) => batch.files)
  const unresolved = R.fromIterableWith(entries, (entry) => [entry.file, entry.unresolved])
  const imports = R.fromIterableWith(entries, (entry) => [entry.file, entry.imports])
  const sources = R.fromIterableWith(entries, (entry) => [entry.file, entry.source])
  return { report: { ...report, excluded }, selected, imports, sources, unresolved }
})

/**
 * Inventory every owned module or one requested package. Missing links remain review data.
 *
 * @category programs
 */
export const linkInventory = Effect.fn("Docs.linkInventory")(function* (
  asked: O.Option<string>
): Effect.fn.Return<string, RepoError, Repo | DocExtractor> {
  const repo = yield* Repo
  const { selected, report } = yield* reviewInventory({ asked })
  const output = O.match(selected, {
    onNone: () => ".data/docs/link-inventory.json",
    onSome: (pkg) => `.data/docs/link-inventory/${pkg.dir}.json`
  })
  const json = yield* encode({ version: 1, ...report }).pipe(Effect.mapError(RepoError.fromPathError(output)))
  yield* repo.write(repo.join(repo.root, output), `${json}\n`)
  return `${output}  ${A.length(report.files)} modules, ${A.length(report.excluded)} exclusions, ${A.length(report.diagnostics)} diagnostics`
})
