/**
 * Lightweight static import-graph reader for bundle reachability tests.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { readFileSync, readdirSync } from "@beep/utils/FileSystem"

const COMMENT_OR_STRING =
  /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`|(?<=[=(\[,:!&|?;{]\s*)\/(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\\\n])+\/[a-z]*/g

const RUNTIME_IMPORT =
  /\b(?:import|export)\s+(?!type\b)(?:\*\s+as\s+[A-Za-z_$][\w$]*|\{[^}]*\}|[A-Za-z_$][\w$]*(?:\s*,\s*(?:\*\s+as\s+[A-Za-z_$][\w$]*|\{[^}]*\}))?|\*)\s+from\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)/g

const decoder = new TextDecoder()

interface StripState {
  readonly cursor: number
  readonly chunks: ReadonlyArray<string>
}

/**
 * Remove line and block comments while keeping string and template literals verbatim.
 *
 * @category converting
 */
export const stripComments = (source: string): string => {
  const initial: StripState = { cursor: 0, chunks: A.empty() }
  const { chunks, cursor } = A.reduce(
    A.fromIterable(Str.matchAll(COMMENT_OR_STRING)(source)),
    initial,
    (state, match) => {
      const token = match[0]
      if (!Str.startsWith("//")(token) && !Str.startsWith("/*")(token)) {
        return state
      }
      const start = match.index
      if (P.isUndefined(start)) {
        return state
      }
      return {
        cursor: start + token.length,
        chunks: A.append(state.chunks, Str.slice(state.cursor, start)(source))
      }
    }
  )
  return A.join(A.append(chunks, Str.slice(cursor)(source)), "")
}

/**
 * Extract runtime module specifiers from a TypeScript source file in source order.
 *
 * @category converting
 */
export const runtimeImportsOf = (source: string): ReadonlyArray<string> =>
  A.getSomes(
    A.map(A.fromIterable(Str.matchAll(RUNTIME_IMPORT)(stripComments(source))), (match) =>
      O.orElse(O.fromUndefinedOr(match[1]), () =>
        O.orElse(O.fromUndefinedOr(match[2]), () => O.fromUndefinedOr(match[3]))
      )
    )
  )

const readTreeLoop = Effect.fnUntraced(function* (input: {
  readonly dirPath: string
  readonly relativePrefix: string
  readonly root: string
}): Effect.fn.Return<ReadonlyArray<readonly [string, string]>, PlatformError.PlatformError> {
  const entries = yield* readdirSync(input.dirPath, { withFileTypes: true })
  const collected = yield* Effect.forEach(
    entries,
    (entry) => {
      const fullPath = `${input.dirPath}/${entry.name}`
      const relPath = Str.isEmpty(input.relativePrefix) ? entry.name : `${input.relativePrefix}/${entry.name}`
      if (entry.isDirectory()) {
        return readTreeLoop({ dirPath: fullPath, relativePrefix: relPath, root: input.root })
      }
      if (!Str.endsWith(".ts")(entry.name)) {
        return Effect.succeed(A.empty<readonly [string, string]>())
      }
      return Effect.map(readFileSync(fullPath), (bytes): ReadonlyArray<readonly [string, string]> => [
        [`${input.root}${relPath}`, decoder.decode(bytes)]
      ])
    },
    { concurrency: 1 }
  )
  return A.flatten(collected)
})

/**
 * Read every `.ts` file under `directoryUrl` into a `HashMap` keyed by `root + relativePath`.
 *
 * @category constructors
 */
export const readTree = Effect.fnUntraced(function* (input: {
  readonly directoryUrl: URL
  readonly root: string
}): Effect.fn.Return<HashMap.HashMap<string, string>, PlatformError.PlatformError> {
  const dirPath = Str.replace(/\/$/u, "")(fileURLToPath(input.directoryUrl))
  const entries = yield* readTreeLoop({ dirPath, relativePrefix: "", root: input.root })
  return HashMap.fromIterable(entries)
})

const normalizeSegments = (segments: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.reduce(segments, A.empty<string>(), (acc, part) => {
    if (Str.isEmpty(part) || part === ".") {
      return acc
    }
    if (part === "..") {
      return A.dropRight(acc, 1)
    }
    return A.append(acc, part)
  })

const resolveRelative: {
  (specifier: string): (fromModule: string) => string
  (fromModule: string, specifier: string): string
} = dual(2, (fromModule: string, specifier: string): string => {
  const dirSegments = A.dropRight(Str.split("/")(fromModule), 1)
  const specSegments = Str.split("/")(specifier)
  const resolved = A.join(normalizeSegments([...dirSegments, ...specSegments]), "/")
  return Str.endsWith(".ts")(resolved) ? resolved : `${resolved}.ts`
})

const isRelative = (specifier: string): boolean => Str.startsWith("./")(specifier) || Str.startsWith("../")(specifier)

interface WalkState {
  readonly visited: HashSet.HashSet<string>
  readonly packages: HashSet.HashSet<string>
}

interface ClosureInput {
  readonly sources: HashMap.HashMap<string, string>
  readonly entry: string
  readonly enter?: (specifier: string) => ReadonlyArray<string>
}

const walkModule = (params: {
  readonly state: WalkState
  readonly moduleKey: string
  readonly input: ClosureInput
}): WalkState => {
  const { input, moduleKey, state } = params
  if (HashSet.has(state.visited, moduleKey)) {
    return state
  }
  const marked: WalkState = {
    visited: HashSet.add(state.visited, moduleKey),
    packages: state.packages
  }
  return input.sources.pipe(
    HashMap.get(moduleKey),
    O.match({
      onNone: () => marked,
      onSome: (source) =>
        A.reduce(runtimeImportsOf(source), marked, (current, specifier) => {
          if (isRelative(specifier)) {
            return walkModule({ state: current, moduleKey: resolveRelative(moduleKey, specifier), input })
          }
          const withPackage: WalkState = {
            visited: current.visited,
            packages: HashSet.add(current.packages, specifier)
          }
          if (P.isUndefined(input.enter)) {
            return withPackage
          }
          return A.reduce(input.enter(specifier), withPackage, (acc, target) =>
            walkModule({ state: acc, moduleKey: target, input })
          )
        })
    })
  )
}

/**
 * Compute the sorted external package specifiers reachable from `entry` via runtime imports.
 *
 * @category getters
 */
export const closure = (input: ClosureInput): Effect.Effect<{ readonly packages: ReadonlyArray<string> }> =>
  Effect.sync(() => {
    const result = walkModule({
      state: { visited: HashSet.empty(), packages: HashSet.empty() },
      moduleKey: input.entry,
      input
    })
    return {
      packages: pipe(result.packages, A.fromIterable, A.sort(Str.Order))
    }
  })
