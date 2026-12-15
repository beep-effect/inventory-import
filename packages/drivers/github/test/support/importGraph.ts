/**
 * The runtime import graph of this package's `src`, read from disk for the bundle reachability tests.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"

import * as ImportGraph from "@beep/import-graph/ImportGraph"

const SOURCE_DIRECTORY = fileURLToPath(new URL("../../src", import.meta.url))

/**
 * Every `.ts` module under `src`, keyed by its path relative to `src` (`GitHubError.rules.ts`, `internal/crypto.ts`).
 *
 * @category constructors
 */
export const readSources = Effect.fnUntraced(function* (): Effect.fn.Return<
  ImportGraph.Sources,
  PlatformError.PlatformError,
  FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* fs.readDirectory(SOURCE_DIRECTORY, { recursive: true })
  const modules = A.sort(A.filter(paths, Str.endsWith(".ts")), Str.Order)
  const entries = yield* Effect.forEach(
    modules,
    (module) => Effect.map(fs.readFileString(`${SOURCE_DIRECTORY}/${module}`), (source) => [module, source] as const),
    { concurrency: 1 }
  )
  return HashMap.fromIterable(entries)
})

/**
 * The sorted module paths of `sources`.
 *
 * @category getters
 */
export const modulesOf = (sources: ImportGraph.Sources): ReadonlyArray<string> =>
  pipe(HashMap.keys(sources), A.fromIterable, A.sort(Str.Order))

/**
 * A bare specifier as a bundle sees it: every `effect/*` module counts as the one `effect` package.
 *
 * @category converting
 */
export const bundleNameOf = (specifier: string): string => (Str.startsWith("effect/")(specifier) ? "effect" : specifier)

/**
 * The bare specifiers a closure reached, with every `effect/*` module collapsed to `effect`, sorted and distinct.
 *
 * @category converting
 */
export const bundleNamesOf = (packages: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.sort(A.dedupe(A.map(packages, bundleNameOf)), Str.Order)

/**
 * The package a bare specifier belongs to: its first segment, or its first two for a scoped name.
 *
 * @category converting
 */
export const packageNameOf = (specifier: string): string =>
  A.join(A.take(Str.split("/")(specifier), Str.startsWith("@")(specifier) ? 2 : 1), "/")
