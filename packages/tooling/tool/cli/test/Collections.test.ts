/**
 * `collections:check` (Benjamin, 2026-11-29, "Effect's collections"): it refuses the native `Map` and `Set` as a value
 * and as a type, passes Effect's collections and the weak ones, and names no exception, though it holds one named to it
 * at its number.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { collections, collectionsSentence, collectionsSpec } from "../src/commands/Laws/Collections.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { collectionPlaces } from "../src/commands/Laws/internal/collectionsCode.ts"
import type { ListedSpec } from "../src/commands/Laws/internal/listed.ts"
import { listedLawOf, listedSentence, readListed } from "../src/commands/Laws/internal/listed.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const header = "/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n"

const places = (source: string) => foundIn(readListed({ file: "packages/x/src/a.ts", source }, collectionPlaces))

describe("laws collections", () => {
  it("refuses the native collections built, called, read as members and tested with instanceof", () => {
    const source = `${header}export const a = new Map<string, number>()
export const b = new Set([1, 2])
export const c = Map.groupBy([1], (n) => n)
export const d = (x: unknown) => x instanceof Set
export const e = new globalThis.Map()
export const f = globalThis.Set
export const g = Set.prototype
`
    expect(places(source)).toEqual([6, 7, 8, 9, 10, 11, 12])
  })

  it("refuses the native collections named as types, their readonly views and nested ones included", () => {
    const source = `${header}export declare const a: Map<string, number>
export declare const b: ReadonlySet<string>
export type C = { readonly byId: ReadonlyMap<string, Set<number>> }
export declare const d: WeakMap<object, Set<string>>
export interface E extends ReadonlySet<string> {}
`
    expect(places(source)).toEqual([6, 7, 8, 8, 9, 10])
  })

  it("passes Effect's collections, the weak ones, and names that only look alike", () => {
    const source = `${header}import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
export const a: HashMap.HashMap<string, number> = HashMap.empty()
export const b: HashSet.HashSet<string> = HashSet.make("x")
export const c = MutableHashMap.empty<string, number>()
export const d = MutableHashSet.empty<string>()
export const e = new WeakMap<object, number>()
export const f = new WeakSet<object>()
export const g = { Map: 1, Set: 2 }
export const h = g.Map + g.Set
export const i = "new Map() in a string"
`
    expect(places(source)).toEqual([])
  })

  // The law's one exception, Oxigraph's solutions read as native Maps in the ontology's question runner, went when the
  // runner read SPARQL Results JSON instead; the mechanism stays, held here on a copy of the spec that names one.
  it.effect(
    "names no exception, and holds a named one at its number of places, refusing one place more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/ontology/test/support/ask.ts"
      expect(collectionsSpec.exceptions).toEqual([])
      const excepted: ListedSpec = {
        ...collectionsSpec,
        exceptions: [{ file, places: 1, reason: "a library hands back a native Map" }]
      }
      const law = (run: { readonly spec: ListedSpec; readonly body: string }) =>
        inTree(
          { [file]: `${header}${run.body}` },
          Effect.gen(function* () {
            yield* onMain()
            const found = yield* listedLawOf({ spec: run.spec, only: [] })
            return A.join(printed(render(listedSentence(run.spec))(found)), "\n")
          })
        )
      const map = "export declare const solution: ReadonlyMap<string, string>\n"
      const one = yield* law({ spec: excepted, body: map })
      const two = yield* law({ spec: excepted, body: `${map}export const s = new Set()\n` })
      const unnamed = yield* law({ spec: collectionsSpec, body: map })
      expect(one).toContain("collections:check OK")
      expect(two).toContain(`err: ${file}:6`)
      expect(unnamed).toContain(`err: ${file}:6`)
    })
  )

  it.effect(
    "given a file, reads only that file, as an edit is answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/x/src/a.ts": `${header}export const a = new Map()\n`,
          "packages/x/src/b.ts": `${header}export const b = new Set()\n`
        },
        Effect.gen(function* () {
          yield* onMain()
          const found = yield* collections(["packages/x/src/a.ts"])
          return A.join(printed(render(collectionsSentence)(found)), "\n")
        })
      )
      expect(said).toContain(`err: packages/x/src/a.ts:6  ${collectionsSpec.instead}`)
      expect(said).not.toContain("packages/x/src/b.ts")
    })
  )
})
