/**
 * The two shape laws: a declared helper that takes the value it acts on last is refused, and so is a property that is
 * not readonly, outside another library's augmented types; each list only shrinks.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  dualHelpers,
  dualSentence,
  dualSpec,
  readonlyProperties,
  readonlySentence,
  readonlySpec
} from "../src/commands/Laws/Shapes.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { listedLaw, listedSentence, readListed } from "../src/commands/Laws/internal/listed.ts"
import { helpersNotDual, mutableProperties, nodesOf } from "../src/commands/Laws/internal/shapesCode.ts"
import { nodes, parsedAs } from "../src/commands/Laws/internal/tryCode.ts"
import { inTree, json, ledgerOf, onMain, printed } from "./support/tree.ts"

const lines: {
  (offsets: typeof helpersNotDual): (source: string) => ReadonlyArray<number>
  (source: string, offsets: typeof helpersNotDual): ReadonlyArray<number>
} = dual(2, (source: string, offsets: typeof helpersNotDual): ReadonlyArray<number> =>
  foundIn(readListed({ file: "a.tsx", source }, offsets))
)

const helpers = `import { dual } from "effect/Function"
export const refusal = (method: string, key: string, cause: unknown) => [method, key, cause]
function problemOf(name: string, error: Error) { return [name, error] }
export const issue = (cause: unknown, method: string) => [cause, method]
export const one = (input: string) => input
export const both = dual(2, (self: string, that: string) => self + that)
export const handed = [1, 2].map((value, input) => value + input)
`

const wider = `export type I = { [key: string]: number }
export class C { count = 0; readonly fixed = 1 }
export type M = { [K in "a" | "b"]: number }
export type N = { readonly [K in "a"]: number }
export type R = { readonly rows: Row[]; readonly kept: ReadonlyArray<Row>; readonly lists: Array<number> }
export const local: Array<number> = []
declare namespace Ours { interface X { y: number } }
type Row = { readonly n: number }
`

const shapes = `export type A = { a: number; readonly b: string }
export interface B { c: boolean; readonly d: number; nested: { readonly e: 1; f: 2 } }
export const g = (props: { readonly h: string }) => props.h
declare global { interface Window { mutable: string } }
declare module "some-library" { interface Options { set: boolean } }
`

// The law, in a repository whose main holds what `inTree` wrote, with an empty ledger for each law unless the tree has
// its own.
const inRepository: {
  (sentence: typeof dualSentence): (self: typeof dualHelpers) => Effect.Effect<ReadonlyArray<string>, RepoError, Repo>
  (self: typeof dualHelpers, sentence: typeof dualSentence): Effect.Effect<ReadonlyArray<string>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("inRepository")(function* (
    law: typeof dualHelpers,
    sentence: typeof dualSentence
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
    const repo = yield* Repo
    // The dual law's ledger was deleted by the sweep of the shape rules; only the readonly law keeps one.
    for (const ledger of [ledgerOf(readonlySpec)]) {
      if (!(yield* repo.exists(repo.join(repo.root, ledger)))) yield* repo.write(repo.join(repo.root, ledger), json({}))
    }
    yield* onMain()
    const found = yield* law
    return printed(render(sentence)(found))
  })
)

describe("laws dual and readonly", () => {
  it("reads a declared helper that takes its subject last, and nothing else", () => {
    expect(lines(helpers, helpersNotDual)).toEqual([2, 3, 4])
  })

  it("requires dual call signatures on inline, interface and object-alias service methods", () => {
    const source = `import * as Context from "effect/Context"
class Inline extends Context.Service<Inline, {
  readonly read: (organization: string, query: string) => number
  write(actor: string, id: string, value: number): number
  readonly one: (organization: string) => number
  readonly ready: number
}>()("Inline") {}
interface Shape {
  readonly read: (organization: string, query: string) => number
}
class Named extends Context.Service<Named, Shape>()("Named") {}
type Alias = { readonly read: (organization: string, query: string) => number }
class Aliased extends Context.Service<Aliased, Alias>()("Aliased") {}
type DualRead = {
  (query: string): (self: string) => number
  (self: string, query: string): number
}
class Good extends Context.Service<Good, { readonly read: DualRead }>()("Good") {}
interface LibraryOptions { read(organization: string, query: string): number }
const options: LibraryOptions = { read: (organization, query) => 1 }
`
    expect(lines(source, helpersNotDual)).toEqual([3, 4, 9, 12])
  })

  it("requires Effect Function dual implementations in service layers, including shorthand and memory twins", () => {
    const source = `import * as Layer from "effect/Layer"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
const live = Layer.effect(Store, Effect.gen(function* () {
  const read = Effect.fn("read")(function* (organization: string, query: string) { return 1 })
  return Store.of({ read, one: (organization: string) => 1 })
}))
const memory = Layer.succeed(Store, { read: (organization: string, query: string) => 1 })
const good = Layer.succeed(Store, { read: dual(2, (self: string, query: string) => 1) })
const unread = Layer.succeed(Store, { read: dual(2, (_self: string, query: string) => 1) })
const fake = Layer.succeed(Store, { read: Other.dual(2, (organization: string, query: string) => 1) })
const options = { read: (organization: string, query: string) => 1 }
const library = Library.configure(options)
`
    expect(lines(source, helpersNotDual)).toEqual([6, 8, 11])
  })

  it("rejects wrong subjects, mismatched arities, missing currying and a foreign dual", () => {
    const source = `import * as Context from "effect/Context"
import * as Layer from "effect/Layer"
import { dual } from "another-library"
class Wrong extends Context.Service<Wrong, {
  readonly order: { (q: string): (self: string) => number; (q: string, self: string): number }
  readonly arity: { (q: string): (self: string) => number; (self: string, q: string, n: number): number }
  readonly bare: { (self: string, q: string): number }
  readonly types: { (q: number): (self: string) => number; (self: string, q: string): number }
  readonly result: { (q: string): (self: string) => string; (self: string, q: string): number }
}>()("Wrong") {}
const memory = Layer.succeed(Wrong, { read: dual(2, (self: string, q: string) => 1) })
`
    expect(lines(source, helpersNotDual)).toEqual([5, 6, 7, 8, 9, 11])
  })

  it("resolves service implementations in their block and ignores callback objects", () => {
    const source = `import * as Layer from "effect/Layer"
import * as Effect from "effect/Effect"
import * as F from "effect/Function"
const read = F.dual(2, (self: string, query: string) => 1)
const unrelated = Effect.gen(function* () {
  const read = (self: string, query: string) => 1
  return { read }
})
const live = Layer.effect(Store, Effect.gen(function* () {
  const options = { callback: (self: string, query: string) => 1 }
  Library.configure(options)
  return Store.of({ read })
}))
`
    expect(lines(source, helpersNotDual)).toEqual([6])
  })

  it("finds a service's helper past one of its name, nearer the layer, in a block the layer is not in", () => {
    const source = `import * as Layer from "effect/Layer"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
const read = (organization: string, query: string) => 1
const unrelated = Effect.gen(function* () {
  const read = dual(2, (self: string, query: string) => 1)
  return { read }
})
const live = Layer.succeed(Store, { read })
`
    expect(lines(source, helpersNotDual)).toEqual([9])
  })

  it("answers for the file it is asked about, however often and after whichever other file", () => {
    const treeOf = (source: string) => O.getOrThrow(parsedAs({ file: "a.ts", source }).program)
    const kept = treeOf("export const one = (input: string) => input\n")
    const broken = treeOf("export const told = (method: string, cause: unknown) => [method, cause]\n")
    expect(A.map([kept, broken, kept, broken], (program) => helpersNotDual(program))).toEqual([[], [13], [], [13]])
    expect(nodesOf(broken)).toBe(nodesOf(broken))
    // A part of a file's tree gives its own nodes, not the file's.
    const program = treeOf("const a = [1]\nconst b = [2]\n")
    const parts = nodes(program["body"])
    expect(parts).toHaveLength(2)
    for (const part of parts) {
      expect(A.map(nodesOf(part), ({ type }) => type)).toEqual([
        "VariableDeclaration",
        "VariableDeclarator",
        "ArrayExpression",
        "Literal",
        "Identifier"
      ])
      expect(nodesOf(part)).toEqual(
        A.filter(nodesOf(program), (node) => node.start >= part.start && node.end <= part.end)
      )
    }
  })

  it("accepts multi-argument currying and optional-argument predicates, and rejects a shadowed dual", () => {
    const source = `import * as Context from "effect/Context"
import * as Layer from "effect/Layer"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
class Store extends Context.Service<Store, {
  readonly run: {
    (args: string[], options?: object): (self: string) => number
    (self: string, args: string[], options?: object): number
  }
}>()("Store") {}
const good = Layer.succeed(Store, { run: dual((args) => args.length >= 2, (self: string, args: string[], options?: object) => 1) })
const bad = Layer.effect(Store, Effect.gen(function* () {
  const dual = (arity: number, body: unknown) => body
  return Store.of({ run: dual(2, (self: string, args: string[]) => 1) })
}))
`
    expect(lines(source, helpersNotDual)).toEqual([14])
  })

  it("requires both forms for multi-parameter currying and leaves single-parameter json pipeable", () => {
    const source = `import * as Context from "effect/Context"
class Store extends Context.Service<Store, {
  readonly json: (schema: string) => (path: string) => number
  readonly twoRest: (query: string, limit: number) => (self: string) => number
}>()("Store") {}
`
    expect(lines(source, helpersNotDual)).toEqual([4])
  })

  it("does not read callback options passed to an unrelated factory in Layer.succeed", () => {
    const source = `import * as Layer from "effect/Layer"
const live = Layer.succeed(Store, Library.configure({ callback: (organization: string, query: string) => 1 }))
const owned = Layer.succeed(Store, Store.of({ read: (organization: string, query: string) => 1 }))
`
    expect(lines(source, helpersNotDual)).toEqual([3])
  })

  it.effect(
    "prints an actionable line for a service method that has no dual contract",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source = `import * as Context from "effect/Context"
export class Store extends Context.Service<Store, {
  readonly read: (organization: string, query: string) => number
}>()("Store") {}
`
      const said = yield* inTree({ "packages/x/src/store.ts": source }, inRepository(dualHelpers, dualSentence))
      expect(said).toContain(`err: packages/x/src/store.ts:3  ${dualSpec.instead}`)
    })
  )

  it("reads a property that is not readonly, and not one in another library's augmented types", () => {
    // Each place is said: line 2 holds three (c, nested and f).
    expect(lines(shapes, mutableProperties)).toEqual([1, 2, 2, 2])
    // An index signature, a class's field, a mapped type, a mutable array in a property, and a namespace of our own;
    // not a local list a function fills.
    expect(lines(wider, mutableProperties)).toEqual([1, 2, 3, 5, 5, 7])
    // A mutable array behind an alias, a mutable tuple, globalThis.Array, a parameter property and an abstract field;
    // a readonly tuple, a readonly parameter property, an accessor (which cannot be readonly) and a tuple in a
    // conditional type's test pass.
    const more = `export type Rows = number[]
export type Pair = { readonly p: [number, string]; readonly q: readonly [number, string] }
export type G = { readonly g: globalThis.Array<number> }
export class D { constructor(private n: number, private readonly m: number) {} }
export class E { accessor f = 1 }
export abstract class F { abstract h: number }
export type IsNever<T> = [T] extends [never] ? true : false
`
    expect(lines(more, mutableProperties)).toEqual([1, 2, 3, 4, 6])
  })

  it("reads Effect.fn helpers and dual's own order; not a library's methods, a typed const or a this parameter", () => {
    const more = `import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
export const told = Effect.fn("told")(function* (method: string, cause: unknown) { return [method, cause] })
export const object = { refusal(method: string, error: Error) { return [method, error] } }
export class G { refusal(method: string, cause: unknown) { return [method, cause] } }
export const wrong = dual(2, (that: string, self: string) => that + self)
export const right = dual(2, (self: string, that: string) => self + that)
export function bound(this: Window, input: string) { return input }
export const reducer: (state: number, input: number) => number = (state, input) => state + input
`
    // The object's and the class's methods, and the typed const, have an order a library's type sets.
    expect(lines(more, helpersNotDual)).toEqual([3, 6])
    // A dual typed as the house writes one is read for its order; so are an arrow under satisfies and an unnamed
    // Effect.fn.
    const typed = `import { dual } from "effect/Function"
import * as Effect from "effect/Effect"
export const a: { (x: number): (self: string) => string; (that: number, self: string): string } = dual(2, (that: number, self: string) => self + that)
export const b = ((n: number, cause: unknown) => [n, cause]) satisfies (n: number, c: unknown) => unknown
export const c = Effect.fn(function* (n: number, self: string) { return self })
export const d: { (that: number): (self: string) => string; (self: string, that: number): string } = dual(2, (self: string, that: number) => self + that)
`
    expect(lines(typed, helpersNotDual)).toEqual([3, 4, 5])
    // Another object's fn is a library's callback; a dual over Effect.fn is read for its order.
    const libraries = `import { dual } from "effect/Function"
import * as Effect from "effect/Effect"
export const a = Atom.fn((input: string, get: unknown) => input)
export const b = dual(2, Effect.fn("b")(function* (that: number, self: string) { return self }))
export const c = vi.fn((n: number, cause: unknown) => cause)
`
    expect(lines(libraries, helpersNotDual)).toEqual([4])
  })

  it.effect(
    "refuses each place in a file no list names, and holds a listed file at its number of places",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree({ "packages/x/src/a.ts": helpers }, inRepository(dualHelpers, dualSentence))
      expect(said).toContain(`err: packages/x/src/a.ts:2  ${dualSpec.instead}`)
      // A spec of the readonly law with a ledger of its own: one file held at two places.
      const listed = "packages/x/src/listed.ts"
      const spec = { ...readonlySpec, ledger: O.some("packages/x/ledger.json") }
      const law = listedLaw(spec)
      const sentence = listedSentence(spec)
      const mutable = (count: number) =>
        A.join(
          A.makeBy(count, (i) => `export type A${i} = { a: number }\n`),
          ""
        )
      const got1 = yield* inTree(
        { "packages/x/ledger.json": json(R.singleton(listed, 2)), [listed]: mutable(2) },
        inRepository(law, sentence)
      )

      expect(got1).toEqual([expect.stringContaining("out: readonly:check OK")])
      const got2 = yield* inTree(
        { "packages/x/ledger.json": json(R.singleton(listed, 2)), [listed]: mutable(3) },
        inRepository(law, sentence)
      )

      expect(got2).toContain(
        `err: ${listed}  breaks the rule in 3 places, more than the 2 packages/x/ledger.json holds it to: a listed file may only lose places. Fix the new ones`
      )
      expect(got2).toContain(`err: ${listed}:1  ${readonlySpec.instead}`)
      expect(got2).toContain(`err: ${listed}:2  ${readonlySpec.instead}`)
      expect(got2).toContain(`err: ${listed}:3  ${readonlySpec.instead}`)
      const got3 = yield* inTree(
        { "packages/x/ledger.json": json(R.singleton(listed, 2)), [listed]: mutable(1) },
        inRepository(law, sentence)
      )

      expect(got3).toContain(
        `err: ${listed}  breaks the rule in 1 places, fewer than the 2 packages/x/ledger.json holds it to: lower its number to 1`
      )
      const got4 = yield* inTree(
        { "packages/x/ledger.json": json(R.singleton(listed, 2)), [listed]: "export type A = { readonly a: 1 }\n" },
        inRepository(law, sentence)
      )

      expect(got4).toContain(
        `err: ${listed}  is listed in packages/x/ledger.json but breaks the rule no more: take its line off`
      )
      // A ledger that names a file not there fails on the ledger alone, and its heading says so.
      const gone = yield* inTree(
        { "packages/x/ledger.json": json({ "packages/x/src/gone.ts": 1 }) },
        inRepository(law, sentence)
      )
      expect(gone[0]).toBe(
        `err: readonly:check FAIL  its ledger, or what it reads, does not hold (.agents/, .codex/, vendor/ and the kit's hashed files are not read; the files in packages/x/ledger.json are listed):`
      )
      // The ui package's components are read; only code another check holds to its source is not: the files a kit
      // manifest hashes. Its local files are read.
      const read = yield* inTree(
        {
          "packages/foundation/ui-system/ui/src/hooks/use-x.ts": shapes,
          "vendor/a.ts": shapes,
          "packages/foundation/modeling/utils/vendor.json": json({
            files: [{ path: "src/a.ts", sha256: "0" }],
            local: ["test/support/fc.ts"]
          }),
          "packages/foundation/modeling/utils/src/a.ts": shapes,
          "packages/foundation/modeling/utils/test/support/fc.ts": shapes
        },
        inRepository(readonlyProperties, readonlySentence)
      )
      expect(read).toContain("err: packages/foundation/ui-system/ui/src/hooks/use-x.ts:1  " + readonlySpec.instead)
      expect(
        A.filter(
          read,
          (line) =>
            Str.startsWith("err: vendor/")(line) || Str.startsWith("err: packages/foundation/modeling/utils/src/")(line)
        )
      ).toEqual([])
      expect(read).toContain("err: packages/foundation/modeling/utils/test/support/fc.ts:1  " + readonlySpec.instead)
    })
  )
})
