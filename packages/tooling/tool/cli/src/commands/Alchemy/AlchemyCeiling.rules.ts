/**
 * The pure part of `vendor alchemy ceiling`: which blocks of Alchemy a file imports, read from its syntax tree; which
 * file of a package its `exports` open for a module; whether a release's declarations hold a block; and the sentences
 * said.
 *
 * **Details**
 *
 * A block is a name the code reads in a module of Alchemy: `Decision` for `Domain.Decision` (a namespace import),
 * `probe` for `import { probe } from "@alchemy.run/domain/Story"`, and a second name where the first is itself a module
 * (`Domain.Decision.make`, when the release exports `Decision` as a module). A module imported for nothing more is a
 * block too, and a release holds it when its `exports` open it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"
import { Project, ts } from "ts-morph"

import { $I } from "../../internal/identity.ts"
import { syntaxNodeTypes } from "../Laws/internal/tryCode.ts"
import type { AlchemyRelease, BlockMissing } from "./AlchemyCeiling.schema.ts"
import { AlchemyBlock, CeilingGap } from "./AlchemyCeiling.schema.ts"

/** A node of the syntax tree, as the parser hands it: plain data. */
type Node = Readonly<Record<string, unknown>> & { readonly type: string }

const isNode = (value: unknown): value is Node => P.isObject(value) && P.isString(value["type"])
const childOf: {
  (key: string): (node: Node) => O.Option<Node>
  (node: Node, key: string): O.Option<Node>
} = dual(2, (node: Node, key: string): O.Option<Node> => O.liftPredicate(node[key], isNode))
const nodesOf = (value: unknown): ReadonlyArray<Node> => (A.isArray(value) ? A.filter(value, isNode) : [])
const textOf: {
  (key: string): (node: Node) => O.Option<string>
  (node: Node, key: string): O.Option<string>
} = dual(2, (node: Node, key: string): O.Option<string> => O.liftPredicate(node[key], P.isString))
const childrenOf = (node: Node): ReadonlyArray<Node> =>
  A.flatMap(R.values(node), (value) => (isNode(value) ? [value] : nodesOf(value)))
/** Walk the AST in preorder with each node's immediate parent. */
const walk = function* (program: Node): Iterable<{ readonly node: Node; readonly parent: O.Option<Node> }> {
  const pending = [{ node: program, parent: O.none<Node>() }]
  for (let current = pending.pop(); current !== undefined; current = pending.pop()) {
    yield current
    const parent = O.some(current.node)
    for (const node of A.reverse(childrenOf(current.node))) pending.push({ node, parent })
  }
}

/** An identifier's name, or a string literal's value (`export { a as "b" }`). */
const nameIn = (node: O.Option<Node>): O.Option<string> =>
  O.flatMap(node, (named) => O.orElse(textOf(named, "name"), () => textOf(named, "value")))

/**
 * The package a specifier names and the subpath asked of its `exports`, when it is one of Alchemy's: `alchemy` and
 * every `@alchemy.run/*`.
 *
 * **Example** (Separating an Alchemy package from its subpath)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { alchemyModule } from "./AlchemyCeiling.rules.ts"
 *
 * alchemyModule("@alchemy.run/domain/Story") // => O.some({ name: "@alchemy.run/domain", subpath: "./Story" })
 * ```
 *
 * @category getters
 */
export const alchemyModule = (specifier: string): O.Option<{ readonly name: string; readonly subpath: string }> => {
  const parts = Str.split(specifier, "/")
  const scoped = Str.startsWith("@alchemy.run/")(specifier) && parts.length >= 2
  const bare = parts[0] === "alchemy"
  if (!scoped && !bare) return O.none()
  const taken = scoped ? 2 : 1
  const rest = A.drop(parts, taken)
  return O.some({
    name: A.join(A.take(parts, taken), "/"),
    subpath: A.isReadonlyArrayNonEmpty(rest) ? `./${A.join(rest, "/")}` : "."
  })
}

/** The file one value of an `exports` map opens for declarations: `types` first, then `import`, then `default`. */
const conditionTarget = (value: unknown): O.Option<string> => {
  if (P.isString(value)) return O.some(value)
  if (!P.isObject(value) || A.isArray(value)) return O.none()
  return O.firstSomeOf(
    A.map(["types", "import", "default"], (key) => (key in value ? conditionTarget(value[key]) : O.none()))
  )
}

/** A key of an `exports` map with one `*`, as its prefix and its suffix. */
const patternOf = (key: string): O.Option<{ readonly key: string; readonly prefix: string; readonly suffix: string }> =>
  O.flatMap(
    O.liftPredicate(Str.split(key, "*"), (parts) => parts.length === 2),
    (parts) => O.all({ key: O.some(key), prefix: A.get(parts, 0), suffix: A.get(parts, 1) })
  )

/** Patterns, the longest prefix first, as Node orders them. */
const patternOrder = Order.mapInput(
  Order.flip(Order.Number),
  (pattern: { readonly prefix: string }) => pattern.prefix.length
)

/**
 * The file a package's `exports` open for a subpath's declarations, relative to the package: an exact key first, then
 * the pattern with the longest prefix, its `*` replaced; none when no key opens it or the key closes it (`null`).
 * A target that names a `.js` file names its `.d.ts`.
 *
 * @category getters
 */
export const exportTarget: {
  /**
   * Data-last. Looking up an unexported subpath.
   *
   * **Example** (Looking up an unexported subpath)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { exportTarget } from "./AlchemyCeiling.rules.ts"
   *
   * exportTarget("./Other")({ "./Story": "./Story.ts" }) // => O.none()
   * ```
   */
  (subpath: string): (exports: unknown) => O.Option<string>
  /**
   * Data-first. Resolving a wildcard type export.
   *
   * **Example** (Resolving a wildcard type export)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { exportTarget } from "./AlchemyCeiling.rules.ts"
   *
   * exportTarget({ "./*": { types: "./lib/*.d.ts" } }, "./Story") // => O.some("lib/Story.d.ts")
   * ```
   */
  (exports: unknown, subpath: string): O.Option<string>
} = dual(2, (exports: unknown, subpath: string): O.Option<string> => {
  const opened = (target: O.Option<string>) =>
    O.map(target, (path) => Str.replace(/^\.\//, "")(Str.replace(/\.js$/, ".d.ts")(path)))
  if (P.isString(exports)) return subpath === "." ? opened(O.some(exports)) : O.none()
  if (!P.isObject(exports) || A.isArray(exports)) return O.none()
  if (subpath in exports) return opened(conditionTarget(exports[subpath]))
  const patterns = A.sort(
    A.filter(
      A.filterMap(R.keys(exports), Filter.fromPredicateOption(patternOf)),
      ({ prefix, suffix }) =>
        subpath.length >= prefix.length + suffix.length &&
        Str.startsWith(prefix)(subpath) &&
        Str.endsWith(suffix)(subpath)
    ),
    patternOrder
  )
  return O.flatMap(A.head(patterns), ({ key, prefix, suffix }) => {
    const matched = Str.slice(prefix.length, subpath.length - suffix.length)(subpath)
    return conditionTarget(exports[key]).pipe(
      O.map((target) => Str.replaceAll("*", matched)(target)),
      opened
    )
  })
})

/** One block a file imports, before the blocks of every file are put together. */
interface Read {
  readonly module: string
  readonly path: ReadonlyArray<string>
}

/** The names read off a namespace's binding: `X.a` and `X.a.b`, in values and in types. */
const memberPaths = ({
  program,
  namespaces
}: {
  readonly program: Node
  readonly namespaces: R.ReadonlyRecord<string, string>
}): ReadonlyArray<Read> =>
  A.fromIterable(
    Iterable.filterMap(
      walk(program),
      Filter.fromPredicateOption(({ node, parent }): O.Option<Read> => {
        const pair = O.flatMap(
          O.liftPredicate(node, (candidate) => candidate.type === "MemberExpression" && candidate["computed"] !== true),
          (member) =>
            O.all({
              from: childOf(member, "object"),
              name: nameIn(childOf(member, "property"))
            })
        )
        const qualified = O.flatMap(
          O.liftPredicate(node, (candidate) => candidate.type === "TSQualifiedName"),
          (name) => O.all({ from: childOf(name, "left"), name: nameIn(childOf(name, "right")) })
        )
        return pair.pipe(
          O.orElse(() => qualified),
          O.flatMap(({ from, name }) =>
            textOf(from, "name").pipe(
              O.filter(() => from.type === syntaxNodeTypes.Identifier),
              O.flatMap((local) => R.get(namespaces, local)),
              O.map((module) => {
                const next = parent.pipe(
                  O.filter((above) => {
                    const inner = above.type === "MemberExpression" ? above["object"] : above["left"]
                    return inner === node && (above.type === "TSQualifiedName" || above["computed"] !== true)
                  }),
                  O.flatMap((above) => nameIn(childOf(above, above.type === "MemberExpression" ? "property" : "right")))
                )
                return { module, path: O.match(next, { onNone: () => [name], onSome: (second) => [name, second] }) }
              })
            )
          )
        )
      })
    )
  )

/**
 * The blocks of Alchemy one file imports: each name imported or re-exported from a module of Alchemy, the names read
 * off a namespace import, and a module imported for nothing more.
 *
 * **Example** (Reading a domain block through its imported namespace)
 *
 * ```ts
 * import { blocksIn } from "./AlchemyCeiling.rules.ts"
 *
 * const source = 'import * as D from "@alchemy.run/domain"\nD.Decision'
 * blocksIn({ file: "sample.ts", source }) // => [{ module: "@alchemy.run/domain", path: [] }, { module: "@alchemy.run/domain", path: ["Decision"] }]
 * ```
 *
 * @category getters
 */
export const blocksIn = ({ file, source }: { readonly file: string; readonly source: string }): ReadonlyArray<Read> => {
  const parsed = parseSync(file, source, { sourceType: "module", lang: Str.endsWith(".tsx")(file) ? "tsx" : "ts" })
  const program: Node = { ...parsed.program, type: "Program" }
  const named = A.filter(
    A.filterMap(
      nodesOf(program["body"]),
      Filter.fromPredicateOption((statement) =>
        childOf(statement, "source").pipe(
          O.flatMap(textOf("value")),
          O.map((module) => ({ statement, module }))
        )
      )
    ),
    ({ module }) => O.isSome(alchemyModule(module))
  )
  const specifiersOf = ({ statement }: (typeof named)[number]) => nodesOf(statement["specifiers"])
  const namespaces = R.fromEntries(
    A.flatMap(named, (entry) =>
      entry.statement.type === "ExportAllDeclaration"
        ? []
        : A.filterMap(
            specifiersOf(entry),
            Filter.fromPredicateOption((specifier): O.Option<readonly [string, string]> =>
              specifier.type === "ImportNamespaceSpecifier"
                ? childOf(specifier, "local").pipe(
                    nameIn,
                    O.filter((local) => local !== "__proto__"),
                    O.map((local) => [local, entry.module])
                  )
                : O.none()
            )
          )
    )
  )
  const reads = A.flatMap(named, (entry): ReadonlyArray<Read> => {
    const { statement, module } = entry
    const specifiers = specifiersOf(entry)
    if (statement.type === "ExportAllDeclaration" || A.isReadonlyArrayEmpty(specifiers)) return [{ module, path: [] }]
    return A.filterMap(
      specifiers,
      Filter.fromPredicateOption((specifier): O.Option<Read> => {
        if (specifier.type === "ImportNamespaceSpecifier") return O.some({ module, path: [] })
        if (specifier.type === "ImportDefaultSpecifier") return O.some({ module, path: ["default"] })
        const key = statement.type === "ImportDeclaration" ? "imported" : "local"
        return childOf(specifier, key).pipe(
          nameIn,
          O.map((name) => ({ module, path: [name] }))
        )
      })
    )
  })
  const dynamic = Iterable.filterMap(
    walk(program),
    Filter.fromPredicateOption(({ node }): O.Option<Read> =>
      node.type === "ImportExpression"
        ? childOf(node, "source").pipe(
            O.flatMap(textOf("value")),
            O.filter((module) => O.isSome(alchemyModule(module))),
            O.map((module) => ({ module, path: [] }))
          )
        : O.none()
    )
  )
  return A.appendAll(A.appendAll(reads, memberPaths({ program, namespaces })), dynamic)
}

const keyOf = (read: Read): string => `${read.module}\u0000${A.join(read.path, ".")}`

/**
 * A block's words: the module, then the names read in it.
 *
 * @category formatting
 */
export const blockWords = (block: Read): string =>
  A.isReadonlyArrayNonEmpty(block.path) ? `${block.module} ${A.join(block.path, ".")}` : block.module

/**
 * The blocks of every file put together, each once with the files that import it, in the order of their words.
 *
 * @category getters
 */
export const blocksOf = (
  files: ReadonlyArray<{ readonly file: string; readonly reads: ReadonlyArray<Read> }>
): ReadonlyArray<AlchemyBlock> => {
  const all = A.flatMap(files, ({ file, reads }) => A.map(reads, (read) => ({ read, file })))
  const grouped = A.groupBy(all, ({ read }) => keyOf(read))
  return A.sort(
    A.map(R.values(grouped), (group) =>
      AlchemyBlock.make({
        module: group[0].read.module,
        path: group[0].read.path,
        files: A.dedupe(
          A.sort(
            A.map(group, ({ file }) => file),
            Order.String
          )
        )
      })
    ),
    Order.mapInput(Order.String, blockWords)
  )
}

/**
 * The files of one release that declarations are read from, by their path inside the package.
 *
 * @category models
 */
export interface ReleaseFiles {
  readonly release: AlchemyRelease
  readonly files: R.ReadonlyRecord<string, string>
}

/** The part of a package's manifest the ceiling reads: its `exports`, and its `types` for a package without them. */
class Manifest extends S.Opaque<Manifest, { readonly brand: unique symbol }>()(
  S.Struct({
    exports: S.Unknown.pipe(S.optionalKey),
    types: S.String.pipe(S.optionalKey)
  }).pipe($I.annotate("CeilingManifest", { description: "The part of a package's manifest the ceiling reads" }))
) {}

/** `Manifest` as it is written. */
declare namespace Manifest {
  export interface Encoded {
    readonly exports?: unknown
    readonly types?: string
  }
}

const decodeManifest = S.decodeUnknownOption(S.fromJsonString(Manifest))

/**
 * Whether a file of a package is one the ceiling reads: declarations, sources and manifests.
 *
 * @category predicates
 */
export const isDeclarationFile = (path: string): boolean =>
  Str.endsWith(".d.ts")(path) || Str.endsWith(".ts")(path) || Str.endsWith(".d.mts")(path) || path === "package.json"

/**
 * Reads whether releases hold each block: every release's files in one project in memory (so one package's
 * declarations reach a sibling's), each module's exports read by TypeScript's checker. A block whose package is not
 * among the releases is not judged here.
 *
 * @category getters
 */
export const gapsIn = ({
  releases,
  blocks
}: {
  readonly releases: ReadonlyArray<ReleaseFiles>
  readonly blocks: ReadonlyArray<AlchemyBlock>
}): ReadonlyArray<CeilingGap> => {
  const project = new Project({
    useInMemoryFileSystem: true,
    skipAddingFilesFromTsConfig: true,
    compilerOptions: {
      noLib: true,
      noEmit: true,
      types: [],
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      allowImportingTsExtensions: true
    }
  })
  const fs = project.getFileSystem()
  for (const { release, files } of releases)
    for (const [path, text] of R.toEntries(files)) fs.writeFileSync(`/node_modules/${release.name}/${path}`, text)
  const manifests = R.fromEntries(
    A.map(releases, ({ release, files }) => [release.name, O.flatMap(R.get(files, "package.json"), decodeManifest)])
  )
  /** The file of a package a block's module opens, from the root of the files in memory. */
  const targetOf = (block: AlchemyBlock): O.Option<string> =>
    O.flatMap(alchemyModule(block.module), ({ name, subpath }) =>
      R.get(manifests, name).pipe(
        O.flatten,
        O.flatMap((read) =>
          read.exports === undefined
            ? subpath === "."
              ? O.some(Str.replace(/^\.\//, "")(read.types ?? "index.d.ts"))
              : O.none()
            : exportTarget(read.exports, subpath)
        ),
        O.map((file) => `/node_modules/${name}/${file}`)
      )
    )
  // Every module is opened before the checker is taken: a checker taken earlier reads the program as it was then.
  const targets = A.map(blocks, (block) => ({ block, target: targetOf(block) }))
  for (const { target } of targets) O.map(target, (path) => project.addSourceFileAtPathIfExists(path))
  project.resolveSourceFileDependencies()
  const checker = project.getTypeChecker().compilerObject
  const exportsOf = (symbol: ts.Symbol): R.ReadonlyRecord<string, ts.Symbol> =>
    R.fromEntries(A.map(checker.getExportsOfModule(symbol), (exported) => [exported.name, exported]))
  const moduleOf = (path: string): O.Option<ts.Symbol> =>
    O.flatMap(O.fromNullishOr(project.getSourceFile(path)), (opened) =>
      O.fromNullishOr(opened.getSymbol()?.compilerSymbol)
    )
  /** The module a name names, when it names one: an alias followed to a file of the package. */
  const asModule = (symbol: ts.Symbol): O.Option<ts.Symbol> => {
    const target = (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol
    return A.some(target.declarations ?? [], ts.isSourceFile) ? O.some(target) : O.none()
  }
  const gap = (found: { readonly block: AlchemyBlock; readonly missing: BlockMissing; readonly at: string }) =>
    O.some(CeilingGap.make(found))
  return A.filterMap(
    targets,
    Filter.fromPredicateOption(({ block, target }) => {
      if (
        alchemyModule(block.module).pipe(
          O.flatMap(({ name }) => R.get(manifests, name)),
          O.isNone
        )
      )
        return O.none()
      const opened = O.flatMap(target, moduleOf)
      if (O.isNone(opened)) return gap({ block, missing: "NoModule", at: block.module })
      const [first, second] = [A.get(block.path, 0), A.get(block.path, 1)]
      if (O.isNone(first)) return O.none()
      const named = R.get(exportsOf(opened.value), first.value)
      if (O.isNone(named)) return gap({ block, missing: "NoName", at: first.value })
      if (O.isNone(second)) return O.none()
      return O.match(asModule(named.value), {
        onNone: () => O.none(),
        onSome: (inner) =>
          R.has(exportsOf(inner), second.value)
            ? O.none()
            : gap({ block, missing: "NoName", at: `${first.value}.${second.value}` })
      })
    })
  )
}

/**
 * One gap, as a line of the report: what is missing, then where the code imports it.
 *
 * @category formatting
 */
export const gapLine = (gap: CeilingGap): string => {
  const where = O.match(A.head(gap.block.files), {
    onNone: () => "",
    onSome: (first) =>
      gap.block.files.length > 1 ? ` (${first} and ${gap.block.files.length - 1} more)` : ` (${first})`
  })
  const why = gap.missing === "NoModule" ? `its exports open no ${gap.at}` : `it has no ${gap.at}`
  return `  not held: ${blockWords(gap.block)}: ${why}${where}`
}

/**
 * The releases read, in words: `@alchemy.run/domain 2.0.0-beta.88`, joined.
 *
 * @category formatting
 */
export const releasesWords = (releases: ReadonlyArray<AlchemyRelease>): string =>
  A.join(
    A.map(releases, (release) => `${release.name} ${release.version}`),
    ", "
  )

/**
 * The closing sentence. For npm's newest releases: every block held and the way out open, or how many are not and the
 * pin stays. For the releases installed, which the code type-checks against: every block held, or the count of the
 * command's own mistakes.
 *
 * @category formatting
 */
export const ceilingSentence = (input: {
  readonly installed: boolean
  readonly releases: ReadonlyArray<AlchemyRelease>
  readonly blocks: number
  readonly gaps: number
}): string => {
  const what = `${input.installed ? "The releases installed" : "npm's newest releases"} (${releasesWords(input.releases)})`
  if (input.installed)
    return input.gaps === 0
      ? `${what} hold all ${input.blocks} blocks of Alchemy the code imports, as they must: the code type-checks against them.`
      : `${what} do not hold ${input.gaps} of the ${input.blocks} blocks of Alchemy the code imports, though the code type-checks against them: the command misreads them.`
  return input.gaps === 0
    ? `${what} hold all ${input.blocks} blocks of Alchemy the code imports: the way out of the pin is open, as vendor/alchemy/README.md says ("The way out").`
    : `${what} do not hold ${input.gaps} of the ${input.blocks} blocks of Alchemy the code imports; the pin stays.`
}
