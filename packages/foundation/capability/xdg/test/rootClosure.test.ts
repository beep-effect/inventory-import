/**
 * Only the `XdgConfig` module loads `@beep/walker`, and no module loads
 * `@beep/config-file` at run time: the closure of each module's run-time imports.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { sourceModules } from "./support/rawModules.ts"

const runtimeSpecifier = /^\s*(?:(?:import|export)\s+(?!type\b)[^;"]*?\bfrom\s+|import\s+)"([^"]+)"/gm

const specifiersOf = (source: string): ReadonlyArray<string> =>
  A.getSomes(A.map(A.fromIterable(Str.matchAll(runtimeSpecifier)(source)), (match) => O.fromUndefinedOr(match[1])))

const isRelative = (specifier: string): boolean => Str.startsWith("./")(specifier) || Str.startsWith("../")(specifier)

const resolveRelative: {
  (importer: string, specifier: string): string
  (specifier: string): (importer: string) => string
} = dual(2, (importer: string, specifier: string): string =>
  pipe(
    Str.split("/")(specifier),
    A.reduce(A.dropRight(Str.split("/")(importer), 1), (segments, part) =>
      Match.value(part).pipe(
        Match.when(".", () => segments),
        Match.when("..", () => A.dropRight(segments, 1)),
        Match.orElse(() => A.append(segments, part))
      )
    ),
    A.join("/")
  )
)

interface Closure {
  readonly modules: HashSet.HashSet<string>
  readonly packages: HashSet.HashSet<string>
  readonly missing: HashSet.HashSet<string>
}

const visit = (state: Closure & { readonly pending: ReadonlyArray<string> }): Closure =>
  A.match(state.pending, {
    onEmpty: () => state,
    onNonEmpty: ([next, ...rest]) => {
      if (HashSet.has(state.modules, next)) return visit({ ...state, pending: rest })
      return O.match(R.get(sourceModules, next), {
        onNone: () => visit({ ...state, pending: rest, missing: HashSet.add(state.missing, next) }),
        onSome: (source) => {
          const specifiers = specifiersOf(source)
          return visit({
            pending: A.appendAll(
              rest,
              A.map(A.filter(specifiers, isRelative), (specifier) => resolveRelative(next, specifier))
            ),
            modules: HashSet.add(state.modules, next),
            packages: A.reduce(
              A.filter(specifiers, (specifier) => !isRelative(specifier)),
              state.packages,
              (set, specifier) => HashSet.add(set, specifier)
            ),
            missing: state.missing
          })
        }
      })
    }
  })

const closure = (entry: string): Closure =>
  visit({ pending: [entry], modules: HashSet.empty(), packages: HashSet.empty(), missing: HashSet.empty() })

const packagesUnder: {
  (found: Closure, prefix: string): ReadonlyArray<string>
  (prefix: string): (found: Closure) => ReadonlyArray<string>
} = dual(2, (found: Closure, prefix: string): ReadonlyArray<string> =>
  found.packages.pipe(A.fromIterable, A.filter(Str.startsWith(prefix)))
)

describe("@beep/xdg import closure walker", () => {
  it.effect("follows side-effect imports and parent-relative specifiers, and skips erased `import type` lines", () =>
    Effect.sync(() => {
      const source = 'import "./side.ts";\nimport { a } from "../up.ts";\nimport type { T } from "./typeOnly.ts";\n'
      assert.deepStrictEqual(specifiersOf(source), ["./side.ts", "../up.ts"])
      assert.strictEqual(resolveRelative("internal/x.ts", "../XdgConfig.data.ts"), "XdgConfig.data.ts")
      assert.strictEqual(resolveRelative("internal/x.ts", "./y.ts"), "internal/y.ts")
      assert.strictEqual(resolveRelative("Xdg.ts", "./Absolute.ts"), "Absolute.ts")
    })
  )

  it.effect("records a resolved edge that names no src module", () =>
    Effect.sync(() => {
      assertTrue(closure("missing.ts").missing.pipe(HashSet.has("missing.ts")))
    })
  )
})

describe("@beep/xdg import closure", () => {
  it.effect("every module but XdgConfig loads neither config-file nor walker", () =>
    Effect.sync(() => {
      const modules = A.filter(R.keys(sourceModules), (module) => module !== "XdgConfig.data.ts")
      assertTrue(A.contains(modules, "XdgBase.schema.ts"))
      for (const module of modules) {
        const found = closure(module)
        assertTrue(found.missing.pipe(HashSet.isEmpty))
        assertFalse(found.modules.pipe(HashSet.has("XdgConfig.data.ts")))
        assert.deepStrictEqual(packagesUnder(found, "@beep/config-file"), [])
        assert.deepStrictEqual(packagesUnder(found, "@beep/walker"), [])
      }
    })
  )

  it.effect("XdgConfig is where walker enters, and it imports config-file for types only", () =>
    Effect.sync(() => {
      const found = closure("XdgConfig.data.ts")
      assertTrue(found.missing.pipe(HashSet.isEmpty))
      assertTrue(found.packages.pipe(HashSet.has("@beep/walker/Walker")))
      assert.deepStrictEqual(packagesUnder(found, "@beep/config-file"), [])
    })
  )
})
