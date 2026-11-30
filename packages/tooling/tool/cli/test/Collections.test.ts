/**
 * `collections:check` (Benjamin, 2026-11-29, "Effect's collections"): it refuses the native `Map` and `Set` as a value
 * and as a type, passes Effect's collections and the weak ones, and holds its one named exception at its number.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { collections, collectionsSentence, collectionsSpec } from "../src/commands/Laws/Collections.check.ts"
import { collectionPlaces } from "../src/commands/Laws/internal/collectionsCode.ts"
import { readListed } from "../src/commands/Laws/internal/listed.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const header = "/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n"

const places = (source: string) => readListed({ file: "packages/x/src/a.ts", source }, collectionPlaces).found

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

  it.effect(
    "passes a named exception at its number of places, and refuses one place more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/ontology/test/support/ask.ts"
      expect(A.map(collectionsSpec.exceptions, (exception) => exception.file)).toEqual([file])
      const law = (body: string) =>
        inTree(
          { [file]: `${header}${body}` },
          Effect.gen(function* () {
            yield* onMain()
            const found = yield* collections([])
            return A.join(printed(render(collectionsSentence)(found)), "\n")
          })
        )
      const one = yield* law("export declare const solution: ReadonlyMap<string, string>\n")
      const two = yield* law("export declare const solution: ReadonlyMap<string, string>\nexport const s = new Set()\n")
      expect(one).toContain("collections:check OK")
      expect(two).toContain(`err: ${file}:6`)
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
