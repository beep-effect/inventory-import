/**
 * A static reader of this package's runtime import graph, for the import-boundary test.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

const COMMENT = /\/\*[\s\S]*?\*\/|(^|\n)\s*\/\/[^\n]*/g

const EDGE =
  /(?:^|\n)\s*(?:import|export)\b(\s+type\b)?\s*(?:[\w$]+\s*,\s*)?(?:\{[^{};]*\}|\*\s*(?:as\s+[\w$]+)?|[\w$]+)\s*from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)/g

/**
 * Source texts by module id, the id being the module's path below the source folder.
 *
 * @category models
 */
export type Sources = HashMap.HashMap<string, string>

const edgeOf = (match: RegExpMatchArray): ReadonlyArray<string> =>
  O.match(O.fromUndefinedOr(match[1]), {
    onNone: () => A.getSomes([O.fromUndefinedOr(match[2]), O.fromUndefinedOr(match[3]), O.fromUndefinedOr(match[4])]),
    onSome: () => A.empty<string>()
  })

/**
 * The module specifiers a source imports or re-exports at runtime, in source order; type-only imports are left out.
 *
 * @category getters
 */
export const runtimeImportsOf = (source: string): ReadonlyArray<string> =>
  A.flatMap(A.fromIterable(Str.matchAll(EDGE)(Str.replace(COMMENT, "$1")(source))), edgeOf)

/**
 * The sources of an `import.meta.glob` of raw texts, keyed by the path after `prefix`.
 *
 * @category constructors
 */
export const fromGlob: {
  (prefix: string): (glob: Readonly<Record<string, string>>) => Sources
  (glob: Readonly<Record<string, string>>, prefix: string): Sources
} = dual(2, (glob: Readonly<Record<string, string>>, prefix: string): Sources =>
  HashMap.fromIterable(A.map(R.toEntries(glob), ([path, text]) => [Str.slice(prefix.length)(path), text] as const))
)

/**
 * The runtime specifiers one module imports, or none when the module has no source.
 *
 * @category getters
 */
export const moduleImportsOf: {
  (module: string): (sources: Sources) => O.Option<ReadonlyArray<string>>
  (sources: Sources, module: string): O.Option<ReadonlyArray<string>>
} = dual(2, (sources: Sources, module: string): O.Option<ReadonlyArray<string>> =>
  O.map(HashMap.get(sources, module), runtimeImportsOf)
)

const isRelative = (specifier: string): boolean => Str.startsWith("./")(specifier) || Str.startsWith("../")(specifier)

const resolveFrom: {
  (specifier: string): (module: string) => string
  (module: string, specifier: string): string
} = dual(2, (module: string, specifier: string): string =>
  A.join(
    A.reduce(Str.split(specifier, "/"), A.dropRight(Str.split(module, "/"), 1), (segments, part) =>
      part === ".." ? A.dropRight(segments, 1) : part === "." ? segments : A.append(segments, part)
    ),
    "/"
  )
)

interface Walk {
  readonly modules: HashSet.HashSet<string>
  readonly packages: HashSet.HashSet<string>
}

const walk = (input: { readonly sources: Sources; readonly module: string; readonly state: Walk }): Walk => {
  if (HashSet.has(input.state.modules, input.module)) return input.state
  const entered: Walk = { modules: HashSet.add(input.state.modules, input.module), packages: input.state.packages }
  return O.match(moduleImportsOf(input.sources, input.module), {
    onNone: () => entered,
    onSome: (specifiers) =>
      A.reduce(specifiers, entered, (state: Walk, specifier): Walk =>
        isRelative(specifier)
          ? walk({ sources: input.sources, module: resolveFrom(input.module, specifier), state })
          : { modules: state.modules, packages: HashSet.add(state.packages, specifier) }
      )
  })
}

/**
 * The runtime import closure of one entry module: every module it reaches, the entry included, and every package
 * specifier those modules import, each list in string order.
 *
 * @category getters
 */
export const closure: {
  (
    entry: string
  ): (sources: Sources) => { readonly modules: ReadonlyArray<string>; readonly packages: ReadonlyArray<string> }
  (
    sources: Sources,
    entry: string
  ): { readonly modules: ReadonlyArray<string>; readonly packages: ReadonlyArray<string> }
} = dual(2, (sources: Sources, entry: string) => {
  const reached = walk({ sources, module: entry, state: { modules: HashSet.empty(), packages: HashSet.empty() } })
  return {
    modules: pipe(A.fromIterable(reached.modules), A.sort(Str.Order)),
    packages: pipe(A.fromIterable(reached.packages), A.sort(Str.Order))
  }
})
