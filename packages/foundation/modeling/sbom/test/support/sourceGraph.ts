import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import * as BeepFileSystem from "@beep/utils/FileSystem"
import { fileURLToPath } from "@beep/utils/NodeUrl"

const decoder = new TextDecoder()

const srcRoot = fileURLToPath(new URL("../../src/", import.meta.url))

const collectSources = (request: {
  readonly directory: string
  readonly prefix: string
}): ReadonlyArray<readonly [string, string]> => {
  const entries = Effect.runSync(BeepFileSystem.readdirSync(request.directory, { withFileTypes: true }))
  return A.flatMap(entries, (entry): ReadonlyArray<readonly [string, string]> => {
    const relative = Str.isEmpty(request.prefix) ? entry.name : `${request.prefix}/${entry.name}`
    const fullPath = `${request.directory}${entry.name}`
    if (entry.isDirectory()) {
      return collectSources({ directory: `${fullPath}/`, prefix: relative })
    }
    if (!Str.endsWith(".ts")(entry.name)) return []
    const text = decoder.decode(Effect.runSync(BeepFileSystem.readFileSync(fullPath)))
    return [[relative, text]]
  })
}

const sources: Readonly<Record<string, string>> = R.fromEntries(collectSources({ directory: srcRoot, prefix: "" }))

/**
 * Every source module in this package by relative module name (for example `Sbom` or `admission`), sorted.
 *
 * @category constants
 */
export const sourceModules: ReadonlyArray<string> = A.sort(R.keys(sources), Str.Order)

/**
 * The raw text of one `src` module; fails loudly for a module that does not exist.
 *
 * @category getters
 */
export const sourceOf = (module: string): string =>
  O.getOrThrowWith(R.get(sources, module), () => new Error(`no source module src/${module}`))

const CLAUSE_EDGE =
  /^(?:import|export)\s+(type\s+)?(?:[\w$]+\s*,\s*)?(?:\{[^}]*\}|\*(?:\s+as\s+[\w$]+)?|[\w$]+)\s+from\s+"([^"]+)"/gm
const TYPE_KEYWORD_GROUP = 1
const SPECIFIER_GROUP = 2

const BARE_IMPORT = /^import\s+"([^"]+)"/gm

/**
 * The edges one module's text names, split into runtime and erased (type-only) specifiers.
 *
 * @category getters
 */
export const edgesOf = (
  source: string
): { readonly runtime: ReadonlyArray<string>; readonly typeOnly: ReadonlyArray<string> } => {
  const clauses = A.fromIterable(Str.matchAll(CLAUSE_EDGE)(source))
  const specifierOf = (match: RegExpMatchArray): ReadonlyArray<string> =>
    P.isUndefined(match[SPECIFIER_GROUP]) ? [] : [match[SPECIFIER_GROUP]]
  return {
    runtime: A.appendAll(
      pipe(
        clauses,
        A.filter((match) => P.isUndefined(match[TYPE_KEYWORD_GROUP])),
        A.flatMap(specifierOf)
      ),
      pipe(
        Str.matchAll(BARE_IMPORT)(source),
        A.fromIterable,
        A.flatMap((match) => (P.isUndefined(match[1]) ? [] : [match[1]]))
      )
    ),
    typeOnly: pipe(
      clauses,
      A.filter((match) => P.isNotUndefined(match[TYPE_KEYWORD_GROUP])),
      A.flatMap(specifierOf)
    )
  }
}

const SIBLING = /^\.\/((?:internal\/)?[A-Za-z]+(?:\.[A-Za-z]+)*\.ts)$/

const siblingOf = (specifier: string): string =>
  pipe(
    O.fromNullishOr(SIBLING.exec(specifier)),
    O.flatMap((match) => O.fromNullishOr(match[1])),
    O.getOrThrowWith(
      () =>
        new Error(`unexpected relative specifier ${specifier}; only ./<Module>.ts or ./internal/<module>.ts is walked`)
    )
  )

const isRelative = Str.startsWith(".")

/**
 * The runtime closure of one or more `src` modules: the sibling modules reached and the bare package specifiers those
 * modules import. Relative edges are followed; bare edges are collected and not entered; type-only edges are skipped
 * because they are erased.
 *
 * @category getters
 */
export const runtimeClosure = (
  entry: string | ReadonlyArray<string>
): { readonly modules: ReadonlyArray<string>; readonly packages: ReadonlyArray<string> } => {
  const walk = (state: {
    readonly frontier: ReadonlyArray<string>
    readonly modules: HashSet.HashSet<string>
    readonly packages: HashSet.HashSet<string>
  }): readonly [HashSet.HashSet<string>, HashSet.HashSet<string>] => {
    const fresh = pipe(
      state.frontier,
      A.filter((module) => !HashSet.has(state.modules, module)),
      A.dedupe
    )
    if (!A.isReadonlyArrayNonEmpty(fresh)) return [state.modules, state.packages]
    const edges = A.flatMap(fresh, (module) => edgesOf(sourceOf(module)).runtime)
    return walk({
      frontier: pipe(edges, A.filter(isRelative), A.map(siblingOf)),
      modules: HashSet.union(state.modules, HashSet.fromIterable(fresh)),
      packages: HashSet.union(state.packages, HashSet.fromIterable(A.filter(edges, (edge) => !isRelative(edge))))
    })
  }
  const initial = P.isString(entry) ? [entry] : entry
  const [modules, packages] = walk({ frontier: initial, modules: HashSet.empty(), packages: HashSet.empty() })
  return {
    modules: pipe(modules, A.fromIterable, A.sort(Str.Order)),
    packages: pipe(packages, A.fromIterable, A.sort(Str.Order))
  }
}

/**
 * The workspace or npm package a bare specifier belongs to (`@beep/spdx/License` is `@beep/spdx`).
 *
 * @category getters
 */
export const packageOf = (specifier: string): string =>
  pipe(Str.split(specifier, "/"), A.take(Str.startsWith("@")(specifier) ? 2 : 1), A.join("/"))
