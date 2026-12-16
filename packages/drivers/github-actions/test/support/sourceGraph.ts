/**
 * The runtime import graph of this package's `src`, read as raw text at build time for the reachability tests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as ImportGraph from "@beep/import-graph/ImportGraph"

const SOURCES = ImportGraph.fromGlob(
  import.meta.glob<string>("../../src/**/*.ts", { query: "?raw", import: "default", eager: true }),
  "../../src/"
)

/**
 * Every `src` module by its `src`-relative path, sorted: a service file by its name alone, an internal one with its
 * folder in front.
 *
 * @category constants
 */
export const sourceModules: ReadonlyArray<string> = pipe(HashMap.keys(SOURCES), A.fromIterable, A.sort(Str.Order))

/**
 * The raw text of one `src` module, or none when `src` holds no such module.
 *
 * @category getters
 */
export const sourceOf = (module: string): O.Option<string> => HashMap.get(SOURCES, module)

const COMMENT = /\/\*[\s\S]*?\*\/|(^|\n)\s*\/\/[^\n]*/g

const BUILTIN_LOAD = /\bprocess\.getBuiltinModule\(\s*"(node:[^"]+)"\s*\)/g

/** A source with its comments taken out, the way the import graph reads it, so prose never counts as code. */
const stripComments = (source: string): string => Str.replace(COMMENT, "$1")(source)

/**
 * The `node:*` builtins a module's code loads through `process.getBuiltinModule`.
 *
 * @category getters
 */
export const builtinsOf = (source: string): ReadonlyArray<string> =>
  A.getSomes(
    A.map(A.fromIterable(Str.matchAll(BUILTIN_LOAD)(stripComments(source))), (match) => O.fromUndefinedOr(match[1]))
  )

/**
 * The runtime edges one module names: its import statements, then its builtin loads.
 *
 * @category getters
 */
export const runtimeEdgesOf = (source: string): ReadonlyArray<string> =>
  A.appendAll(ImportGraph.runtimeImportsOf(source), builtinsOf(source))

/**
 * The runtime edges of one `src` module by its path; a module `src` does not hold names none.
 *
 * **Gotchas**
 *
 * An unknown path reads as a module with no edges, so a test that names a module checks that it exists: the source
 * census pins every path the tests use to a real module.
 *
 * @category getters
 */
export const moduleEdgesOf = (module: string): ReadonlyArray<string> =>
  O.match(sourceOf(module), { onNone: () => A.empty<string>(), onSome: runtimeEdgesOf })

const moduleBuiltinsOf = (module: string): ReadonlyArray<string> =>
  O.match(sourceOf(module), { onNone: () => A.empty<string>(), onSome: builtinsOf })

/**
 * What one `src` module reaches at runtime.
 *
 * @category models
 */
export interface RuntimeClosure {
  /** Every module reached, the entry included, sorted. */
  readonly modules: ReadonlyArray<string>
  /** Every package or builtin those modules load, sorted and distinct. */
  readonly packages: ReadonlyArray<string>
}

/**
 * The runtime closure of one `src` module: the modules it reaches and every package or builtin those modules load.
 *
 * @category getters
 */
export const runtimeClosure = (entry: string): RuntimeClosure => {
  const { modules, packages } = ImportGraph.closure(SOURCES, entry)
  const builtins = A.flatMap(modules, moduleBuiltinsOf)
  return { modules, packages: A.sort(A.dedupe(A.appendAll(packages, builtins)), Str.Order) }
}
