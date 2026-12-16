/**
 * A static reader of a package's runtime import graph, for the tests that hold a module boundary.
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
 * The source texts of a package, by module id: the module's path below the source folder.
 *
 * **Details**
 *
 * A test builds it with {@link fromGlob} from an `import.meta.glob` of raw texts, so no file is read here.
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
 * The module specifiers a source imports or re-exports at runtime, in source order.
 *
 * **Details**
 *
 * Static imports, re-exports, side-effect imports and dynamic `import()` calls with a literal specifier count.
 * Type-only imports and anything inside a comment are left out.
 *
 * **Example** (Reading the runtime imports of one source)
 *
 * ```ts
 * import { runtimeImportsOf } from "@beep/import-graph/ImportGraph"
 *
 * runtimeImportsOf('import * as O from "effect/Option"\nimport type { X } from "./X.ts"\nexport * from "./Y.ts"\n')
 * // => ["effect/Option", "./Y.ts"]
 * ```
 *
 * @category getters
 */
export const runtimeImportsOf = (source: string): ReadonlyArray<string> =>
  A.flatMap(A.fromIterable(Str.matchAll(EDGE)(Str.replace(COMMENT, "$1")(source))), edgeOf)

/**
 * The sources of an `import.meta.glob` of raw texts, each keyed by its path after `prefix`.
 *
 * **When to use**
 *
 * In a boundary test, over an eager `import.meta.glob` of the raw texts of the source folder's modules, with the
 * glob's own folder as the prefix, so each module id is its path below the source folder.
 *
 * @category constructors
 */
export const fromGlob: {
  /**
   * Data-last: the prefix first, for a pipe.
   *
   * **Example** (Keying a glob's texts in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as HashMap from "effect/HashMap"
   * import { fromGlob } from "@beep/import-graph/ImportGraph"
   *
   * pipe({ "../src/A.ts": "" }, fromGlob("../src/"), HashMap.has("A.ts"))
   * // => true
   * ```
   */
  (prefix: string): (glob: R.ReadonlyRecord<string, string>) => Sources
  /**
   * Data-first: the glob and the prefix.
   *
   * **Example** (Keying a glob's texts)
   *
   * ```ts
   * import * as HashMap from "effect/HashMap"
   * import { fromGlob } from "@beep/import-graph/ImportGraph"
   *
   * const sources = fromGlob({ "../src/A.ts": "", "../src/rdf/B.ts": "" }, "../src/")
   * HashMap.size(sources)
   * // => 2
   * ```
   */
  (glob: R.ReadonlyRecord<string, string>, prefix: string): Sources
} = dual(2, (glob: R.ReadonlyRecord<string, string>, prefix: string): Sources =>
  HashMap.fromIterable(A.map(R.toEntries(glob), ([path, text]) => [Str.slice(prefix.length)(path), text] as const))
)

/**
 * The runtime specifiers one module imports, or none when the sources hold no such module.
 *
 * @category getters
 */
export const moduleImportsOf: {
  /**
   * Data-last: the module first, for a pipe.
   *
   * **Example** (Reading one module's imports in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { fromGlob, moduleImportsOf } from "@beep/import-graph/ImportGraph"
   *
   * const sources = fromGlob({ "../src/A.ts": 'import * as B from "./B.ts"\n' }, "../src/")
   * pipe(sources, moduleImportsOf("A.ts"), O.getOrElse(() => []))
   * // => ["./B.ts"]
   * ```
   */
  (module: string): (sources: Sources) => O.Option<ReadonlyArray<string>>
  /**
   * Data-first: the sources and the module.
   *
   * **Example** (Reading a module the sources do not hold)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { fromGlob, moduleImportsOf } from "@beep/import-graph/ImportGraph"
   *
   * const imports = moduleImportsOf(fromGlob({}, "../src/"), "A.ts")
   * O.isNone(imports)
   * // => true
   * ```
   */
  (sources: Sources, module: string): O.Option<ReadonlyArray<string>>
} = dual(2, (sources: Sources, module: string): O.Option<ReadonlyArray<string>> =>
  HashMap.get(sources, module).pipe(O.map(runtimeImportsOf))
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
  return moduleImportsOf(input.sources, input.module).pipe(
    O.match({
      onNone: () => entered,
      onSome: (specifiers) =>
        A.reduce(specifiers, entered, (state: Walk, specifier): Walk =>
          isRelative(specifier)
            ? walk({ sources: input.sources, module: resolveFrom(input.module, specifier), state })
            : { modules: state.modules, packages: HashSet.add(state.packages, specifier) }
        )
    })
  )
}

/**
 * The runtime import closure of one entry module: every module it reaches, the entry included, and every package
 * specifier those modules import, each list in string order.
 *
 * **Details**
 *
 * Relative specifiers are followed through the sources; any other specifier is a package and is not followed. A
 * module the sources do not hold is still counted as reached.
 *
 * @category getters
 */
export const closure: {
  /**
   * Data-last: the entry first, for a pipe.
   *
   * **Example** (Reading an entry's closure in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { closure, fromGlob } from "@beep/import-graph/ImportGraph"
   *
   * const sources = fromGlob(
   *   { "../src/A.ts": 'import * as B from "./B.ts"\n', "../src/B.ts": 'import * as O from "effect/Option"\n' },
   *   "../src/"
   * )
   * pipe(sources, closure("A.ts"))
   * // => { modules: ["A.ts", "B.ts"], packages: ["effect/Option"] }
   * ```
   */
  (
    entry: string
  ): (sources: Sources) => { readonly modules: ReadonlyArray<string>; readonly packages: ReadonlyArray<string> }
  /**
   * Data-first: the sources and the entry.
   *
   * **Example** (Reading the packages an entry reaches)
   *
   * ```ts
   * import { closure, fromGlob } from "@beep/import-graph/ImportGraph"
   *
   * const sources = fromGlob({ "../src/A.ts": 'import * as A from "effect/Array"\n' }, "../src/")
   * closure(sources, "A.ts").packages
   * // => ["effect/Array"]
   * ```
   */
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
