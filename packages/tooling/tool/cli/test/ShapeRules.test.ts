/**
 * The shape-rules laws (R1 to R6): each refuses a broken case and passes the form it asks for.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { sharedSpecs, sharedTasks } from "../src/commands/Check/SharedLaws.task.ts"
import {
  dualGeneratorsSpec,
  dualPlainSpec,
  fnGenSpec,
  fnReturnSentence,
  fnReturnSpec,
  fnReturns,
  opaqueStructsSpec,
  schemaTypesSpec,
  secretFields,
  secretFieldsSentence,
  secretFieldsSpec,
  serviceShapeSpec
} from "../src/commands/Laws/ShapeRules.check.ts"
import { SweepFinding, sweepFiles, sweepLower, sweepPlaces, sweptSpecs } from "../src/commands/Laws/Sweep.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { listedLaw, listedSentence, listedTogether, readListed } from "../src/commands/Laws/internal/listed.ts"
import {
  clearSecretFields,
  generatorsNotDual,
  generatorsUntyped,
  generatorsWrapped,
  innerNotDual,
  namedStructs,
  plainHelpersNotDual,
  schemaTypesBroken,
  servicesUnshaped,
  staticsNotDual,
  typesNotDual
} from "../src/commands/Laws/internal/shapesCode.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const lines: {
  (offsets: typeof servicesUnshaped): (source: string) => ReadonlyArray<number>
  (source: string, offsets: typeof servicesUnshaped): ReadonlyArray<number>
} = dual(2, (source: string, offsets: typeof servicesUnshaped): ReadonlyArray<number> =>
  foundIn(readListed({ file: "a.ts", source }, offsets))
)

describe("laws service-shape (R1)", () => {
  it("passes a named shape and a layer that names each member", () => {
    const source = `import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
export interface StoreShape {
  readonly ready: boolean
}
export class Store extends Context.Service<Store, StoreShape>()("Store") {}
export const live = Layer.effect(Store, Effect.gen(function* () {
  const ready: StoreShape["ready"] = true
  return Store.of({ ready })
}))
export const plain = Layer.sync(Store, () => {
  const ready: StoreShape["ready"] = false
  return Store.of({ ready })
})
`
    expect(lines(source, servicesUnshaped)).toEqual([])
  })

  it("reads the member named in its own layer, not one of the same name in another", () => {
    const source = `import * as Context from "effect/Context"
import * as Layer from "effect/Layer"
export interface AShape { readonly rows: number }
export class A extends Context.Service<A, AShape>()("A") {}
export interface BShape { readonly rows: number }
export class B extends Context.Service<B, BShape>()("B") {}
export const a = Layer.sync(A, () => {
  const rows: AShape["rows"] = 1
  return A.of({ rows })
})
export const b = Layer.sync(B, () => {
  const rows: BShape["rows"] = 2
  return B.of({ rows })
})
`
    expect(lines(source, servicesUnshaped)).toEqual([])
  })

  it("refuses an inline shape, a shape of another name, logic in X.of and an object with no X.of", () => {
    const source = `import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
export class Inline extends Context.Service<Inline, { readonly ready: boolean }>()("Inline") {}
interface Other { readonly ready: boolean }
export class Named extends Context.Service<Named, Other>()("Named") {}
export const live = Layer.effect(Named, Effect.gen(function* () {
  const ready = true
  return Named.of({ ready, other: 1 })
}))
export const memory = Layer.succeed(Named, { ready: true })
`
    expect(lines(source, servicesUnshaped)).toEqual([4, 6, 9, 9, 11])
  })

  it("passes a member-building helper and an endpoint group that name each member", () => {
    const source = `import * as Effect from "effect/Effect"
interface StoreShape { readonly a: Effect.Effect<number>; readonly b: Effect.Effect<number> }
export const part = (): Pick<StoreShape, "a"> => {
  const a: StoreShape["a"] = Effect.succeed(1)
  return { a }
}
export const itemsEndpoints = Effect.gen(function* () {
  const list = Effect.fn("x.list")(function* (): Effect.fn.Return<number> {
    return 1
  })
  return { list }
})
`
    expect(lines(source, servicesUnshaped)).toEqual([])
  })

  it("refuses a helper's inline or untyped member and an endpoint written inline, returned or handed to handleAll", () => {
    const source = `import * as Effect from "effect/Effect"
interface StoreShape { readonly a: Effect.Effect<number>; readonly b: Effect.Effect<number> }
export const part = (): Pick<StoreShape, "a" | "b"> => {
  const a = Effect.succeed(1)
  return { a, b: Effect.succeed(2) }
}
export const itemsEndpoints = Effect.gen(function* () {
  return { list: Effect.fn("x.list")(function* (): Effect.fn.Return<number> { return 1 }) }
})
export const group = (handlers: { handleAll: (o: object) => void }) =>
  handlers.handleAll({ me: Effect.fnUntraced(function* (): Effect.fn.Return<number> { return 1 }) })
`
    expect(lines(source, servicesUnshaped)).toEqual([5, 5, 8, 11])
  })

  it("leaves a function that returns a data type named Shape, and an Effect.gen that is not an endpoint group", () => {
    const source = `import * as Effect from "effect/Effect"
type FacetsShape = { readonly total: number }
export const facetsOf = (total: number): FacetsShape => ({ total: total + 1 })
export const fixture = Effect.gen(function* () {
  return { save: Effect.fn("save")(function* (): Effect.fn.Return<number> { return 1 }) }
})
`
    expect(lines(source, servicesUnshaped)).toEqual([])
  })
})

describe("laws fn-return (R2)", () => {
  it("refuses a generator with no Effect.fn.Return and passes one with it", () => {
    const source = `import * as Effect from "effect/Effect"
export const typed = Effect.fn("typed")(function* (): Effect.fn.Return<number> { return 1 })
export const bare = Effect.fn("bare")(function* () { return 1 })
export const untraced = Effect.fnUntraced(function* (): number { return 1 })
export const notGenerator = Effect.fn("plain")(() => Effect.succeed(1))
`
    expect(lines(source, generatorsUntyped)).toEqual([3, 4])
  })

  it("refuses a function that returns Effect.gen, chained or not, and passes Effect.fn, a value and a generator", () => {
    const source = `import * as Effect from "effect/Effect"
const attempt = (tries: number): Effect.Effect<number> => Effect.gen(function* () { return tries }).pipe(Effect.orDie)
export function named(x: number) { return Effect.gen(function* () { return x }) }
it.effect("a test", () => Effect.gen(function* () {}))
Effect.forEach([1], (n) => {
  return Effect.gen(function* () { return n })
})
export const typed = Effect.fn("typed")(function* (x: number): Effect.fn.Return<number> { return x })
export const value = Effect.gen(function* () { return 1 })
export const mapped = (x: number) => Effect.map(Effect.gen(function* () { return x }), (n) => n)
export const inner = (x: number) => Effect.succeed(() => Effect.gen(function* () { return x }))
`
    expect(lines(source, generatorsWrapped)).toEqual([2, 3, 4, 5, 11])
  })
})

describe("laws dual, named generators (R3)", () => {
  it("refuses a named generator of two values that is not dual, whatever they are called or typed", () => {
    const source = `import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
export const two = Effect.fn("two")(function* (a: string, b: number): Effect.fn.Return<string> { return a })
export const typed: (a: string, b: number) => Effect.Effect<string> = Effect.fnUntraced(function* (a: string, b: number): Effect.fn.Return<string> { return a })
export const one = Effect.fn("one")(function* (a: string): Effect.fn.Return<string> { return a })
export const both: {
  (b: number): (self: string) => Effect.Effect<string>
  (self: string, b: number): Effect.Effect<string>
} = dual(2, Effect.fn("both")(function* (self: string, b: number): Effect.fn.Return<string> { return self }))
export const handed = Effect.forEach([1], Effect.fnUntraced(function* (n: number, i: number): Effect.fn.Return<number> { return n + i }))
`
    expect(lines(source, generatorsNotDual)).toEqual([3, 4])
  })
})

describe("laws dual, plain functions at module scope (dual, widened)", () => {
  it("refuses a named plain function of two values that is not dual, whatever they are called, exported or not", () => {
    const source = `import { dual } from "effect/Function"
const servedIn = (edge: number, answer: number, dispose: number): number => edge + answer + dispose
export function sum(a: number, b: number): number { return a + b }
export const named = function (a: string, b: string): string { return a + b }
export default function joined(a: string, b: string): string { return a + b }
const one = (a: number): number => a
const typed: (a: number, b: number) => number = (a, b) => a + b
const useThing = (a: number, b: number): number => a + b
const both: { (b: number): (self: number) => number; (self: number, b: number): number } = dual(2, (self: number, b: number): number => self + b)
const outer = (a: number): number => {
  const inner = (x: number, y: number): number => x + y
  return inner(a, a)
}
const withThis = function (this: unknown, a: number): number { return a }
`
    expect(lines(source, plainHelpersNotDual)).toEqual([2, 3, 4, 5])
  })

  it("leaves a helper naming its subject to the older reader, so a place is counted once", () => {
    const source = `const refusal = (method: string, cause: unknown): string => method
`
    expect(lines(source, plainHelpersNotDual)).toEqual([])
  })
})

describe("laws dual, a class's statics (dual covers class statics)", () => {
  it("refuses a static method and an untyped static function field of two values, on a class at module scope", () => {
    const source = `import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
export class Csv {
  static parseResult(text: string, options: number): string { return text }
  static readonly parse = Effect.fn("Csv.parse")((text: string, options: number) => Effect.succeed(text))
  static readonly sniff = (sample: string, options: number): string => sample
  private static hidden(a: number, b: number): number { return a + b }
}
export const Boxed = class {
  static join(a: string, b: string): string { return a + b }
}
`
    expect(lines(source, staticsNotDual)).toEqual([4, 5, 6, 7, 10])
  })

  it("passes a dual static, a typed static, an instance method, a one-value static, a hook and an inner class", () => {
    const source = `import { dual } from "effect/Function"
export class Csv {
  private constructor() {}
  static readonly parseResult: {
    (text: string, options: number): string
    (options: number): (text: string) => string
  } = dual(2, (text: string, options: number): string => text)
  static readonly typed: (a: number, b: number) => number = (a, b) => a + b
  static one(a: number): number { return a }
  static readonly none = 1
  static get both(): number { return 1 }
  join(a: string, b: string): string { return a + b }
  static useThing(a: number, b: number): number { return a + b }
  static withThis(this: unknown, a: number): number { return a }
}
const outer = (a: number): number => {
  class Inner { static add(x: number, y: number): number { return x + y } }
  return Inner.add(a, a)
}
`
    expect(lines(source, staticsNotDual)).toEqual([])
  })
})

describe("laws dual, every function but a hook (dual covers every function but a hook)", () => {
  it("refuses a declared function type of two values with one signature, a member, an alias or a typed const", () => {
    const source = `export interface Holds {
  readonly left: (registry: string, member: string, held: number) => void
  readonly looked: (member: string) => void
  write(key: string, value: string): void
  (a: number, b: number): number
}
export type Compare = (a: number, b: number) => number
export interface Props { readonly onFilterUpdate?: (filterId: string, updates: number) => void }
const typed: (a: number, b: number) => number = (a, b) => a + b
export const read = (options: { readonly onPiece: (piece: string, at: number) => void }): number => 1
export class Kept { readonly step: (text: string, i: number) => number = (text, i) => i }
`
    expect(lines(source, typesNotDual)).toEqual([2, 4, 5, 7, 8, 9, 10, 11])
  })

  it("passes a dual type, overloaded methods, a hook, one value, a callback's type and another library's types", () => {
    const source = `export interface Holds {
  readonly left: { (member: string, held: number): (registry: string) => void; (registry: string, member: string, held: number): void }
  write(value: string): (key: string) => void
  write(key: string, value: string): void
  readonly useThing: (a: number, b: number) => number
  readonly one: (a: number) => number
  readonly withThis: (this: unknown, a: number) => number
}
export type Compare = { (b: number): (a: number) => number; (a: number, b: number): number }
export const sorted = (rows: ReadonlyArray<number>, by: (a: number, b: number) => number): ReadonlyArray<number> => rows
const go: History["pushState"] = (state, title, to) => undefined
declare global { interface Window { readonly answer: (a: number, b: number) => number } }
declare module "x" { export type Fold = (a: number, b: number) => number }
`
    expect(lines(source, typesNotDual)).toEqual([])
  })

  it("refuses a function declared inside another, an own object's member and a class's instance member", () => {
    const source = `import * as Effect from "effect/Effect"
export const outer = (a: number): number => {
  const inner = (x: number, y: number): number => x + y
  function declared(x: number, y: number): number { return x + y }
  return inner(a, declared(a, a))
}
export const Screen = (): number => {
  const onDraftChange = (index: number, value: string): number => index
  return onDraftChange(1, "")
}
export const store = {
  put: (key: string, value: string): string => key,
  nested: { take(key: string, at: number): string { return key } }
}
export const makeStore = () => ({ write: (key: string, value: string): string => key })
export class Machine {
  span(from: number, to: number): number { return to - from }
  readonly step = (text: string, i: number): number => i
}
export const later = (): number => {
  class Inner { static add(x: number, y: number): number { return x + y } }
  return Inner.add(1, 2)
}
`
    expect(lines(source, innerNotDual)).toEqual([3, 4, 8, 12, 13, 15, 17, 18, 21])
  })

  it("passes a callback handed to a call, a typed or library-typed object, a hook's name, a dual and one value", () => {
    const source = `import * as A from "effect/Array"
import { dual } from "effect/Function"
export const total = (rows: ReadonlyArray<number>): number => {
  const sum = A.reduce(rows, 0, (acc: number, n: number) => acc + n)
  const both: { (b: number): (self: number) => number; (self: number, b: number): number } = dual(2, (self: number, b: number): number => self + b)
  const go: History["pushState"] = (state, title, to) => undefined
  const one = (n: number): number => n
  const useThing = (a: number, b: number): number => a + b
  return both(sum, one(useThing(1, 2)))
}
export const storage = { setItem: (key: string, value: string): void => undefined } satisfies Pick<Storage, "setItem">
export const typedStore: Pick<Storage, "setItem"> = { setItem: (key, value) => undefined }
export const made = (): Pick<Storage, "setItem"> => ({ setItem: (key, value) => undefined })
export const handed = A.map([1], (n) => ({ fold: (a: number, b: number): number => a + b }))
export const withGetter = { get size(): number { return 1 } }
export class Machine {
  constructor(a: number, b: number) {}
  static readonly both = 1
  one(n: number): number { return n }
  readonly typed: Pick<Storage, "setItem">["setItem"] = (key, value) => undefined
}
const refusal = (method: string, cause: unknown): string => method
`
    expect(lines(source, innerNotDual)).toEqual([])
  })
})

describe("schema-types checks secret fields (SF-2)", () => {
  it("refuses a planted password and a token under a local schema alias", () => {
    const source = `import * as S from "effect/Schema"
const Typed = S.String
const account = S.Struct({ password: S.String, apiKey: S.RedactedFromValue(Typed) })
class Refused extends S.TaggedError<Refused>()("Refused", { token: Typed.pipe(S.annotateKey({ description: "token" })) }) {}`
    expect(lines(source, clearSecretFields)).toEqual([3, 4])
  })
})

describe("laws schema-types (R4, R5)", () => {
  it("passes a schema with its type and written-out Encoded, and a class with its Encoded interface", () => {
    const source = `import * as S from "effect/Schema"
export const Sku = S.String.pipe(S.brand("Sku"))
export type Sku = typeof Sku.Type
export declare namespace Sku {
  export type Encoded = string
}
export class Row extends S.Opaque<Row, { readonly brand: unique symbol }>()(S.Struct({ sku: Sku })) {}
export declare namespace Row {
  export interface Encoded {
    readonly sku: Sku.Encoded
  }
}
export const read = (row: Row): Sku => row.sku
`
    expect(lines(source, schemaTypesBroken)).toEqual([])
  })

  it("reads a schema annotated in a pipe on an imported value", () => {
    expect(
      lines('export const Code = Base.pipe($I.annotate("Code", { description: "A code" }))', schemaTypesBroken)
    ).toEqual([1])
  })

  it("refuses a schema with no namespace, an Encoded that is a typeof, a class with none, and typeof X.Type in use", () => {
    const source = `import * as S from "effect/Schema"
export const Sku = S.String
export type Sku = typeof Sku.Type
export const Code = S.String
export type Code = typeof Code.Type
export declare namespace Code {
  export type Encoded = typeof Code.Encoded
}
export class Row extends S.Opaque<Row, { readonly brand: unique symbol }>()(S.Struct({ sku: Sku })) {}
export const read = (row: typeof Row.Type): typeof Code.Encoded => row.sku
export const decode = S.decodeUnknownEffect(Code)
`
    expect(lines(source, schemaTypesBroken)).toEqual([2, 4, 7, 9, 10, 10])
  })
})

describe("laws opaque-structs (R6)", () => {
  it("refuses a named struct with or without a pipe, and passes one inside an S.Opaque class", () => {
    const source = `import * as S from "effect/Schema"
const Row = S.Struct({ a: S.String })
export const Tagged = S.TaggedStruct("Tagged", { a: S.String }).pipe(S.annotate({}))
export class Good extends S.Opaque<Good, { readonly brand: unique symbol }>()(S.Struct({ a: S.String })) {}
export const Nested = S.Array(S.Struct({ a: S.String }))
`
    expect(lines(source, namedStructs)).toEqual([2, 3])
    expect(opaqueStructsSpec.instead).toContain('$I.annotate("X", { description })')
  })
})

describe("the shape-rules laws over a repository", () => {
  it("keeps every shape rule in the sweep without a ledger", () => {
    const shapeSpecs = [
      serviceShapeSpec,
      fnReturnSpec,
      fnGenSpec,
      dualGeneratorsSpec,
      dualPlainSpec,
      schemaTypesSpec,
      secretFieldsSpec,
      opaqueStructsSpec
    ]
    expect(A.filter(sweptSpecs, (spec) => O.isSome(spec.ledger))).toEqual([])
    expect(A.every(shapeSpecs, (spec) => A.contains(sweptSpecs, spec))).toBe(true)
  })

  it.effect(
    "reports the planted SF-2 password on its source line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/x/src/Login.ts":
            'import * as S from "effect/Schema"\nconst Login = S.Struct({ password: S.String })'
        },
        Effect.gen(function* () {
          yield* onMain()
          const found = yield* secretFields
          return printed(render(secretFieldsSentence)(found))
        })
      )
      expect(said).toContain(`err: packages/x/src/Login.ts:2  ${secretFieldsSpec.instead}`)
    })
  )

  it.effect(
    "refuses a place outside a named exception, with no ledger, and names the line with what to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/x/src/a.ts":
            'import * as Effect from "effect/Effect"\nexport const f = Effect.fn("f")(function* () { return 1 })\n'
        },
        Effect.gen(function* () {
          yield* onMain()
          const found = yield* fnReturns
          return printed(render(fnReturnSentence)(found))
        })
      )
      expect(said).toContain(`err: packages/x/src/a.ts:2  ${fnReturnSpec.instead}`)
    })
  )

  it.effect(
    "names every place under a path and has no ledgers to lower",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const generators =
        'import * as Effect from "effect/Effect"\nexport const f = Effect.fn("f")(function* () { return 1 })\n'
      const said = yield* inTree(
        {
          "packages/x/src/a.ts": generators,
          "packages/x/src/b.ts": generators,
          "packages/x/src/c.ts": "export const add = (a: number, b: number): number => a + b\n",
          "packages/x/src/d.ts":
            'import * as Effect from "effect/Effect"\nexport const g = (x: number) => Effect.gen(function* () { return x })\n'
        },
        Effect.gen(function* () {
          yield* onMain()
          const placed = yield* sweepPlaces("packages/x")
          const lowered = yield* sweepLower
          return {
            placed: printed(render(SweepFinding.sweepSentence)(placed)),
            lowered: printed(render(SweepFinding.sweepSentence)(lowered))
          }
        })
      )
      expect(said.placed).toContain("out: packages/x/src/a.ts:2  fn-return:check")
      expect(said.placed).toContain("out: packages/x/src/b.ts:2  fn-return:check")
      expect(said.placed).toContain("out: packages/x/src/c.ts:1  dual:check")
      expect(said.placed).toContain("out: packages/x/src/d.ts:2  fn-return:check")
      expect(said.lowered).toEqual(["out: 0 files lowered in 0 ledgers"])
    })
  )

  it.effect(
    "names an edited file with a place no exception allows, and says nothing of one with none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const generator = 'export const f = Effect.fn("f")(function* () { return 1 })\n'
      const source = (count: number) => `import * as Effect from "effect/Effect"\n${Str.repeat(count)(generator)}`
      const said = yield* inTree(
        {
          "packages/x/src/a.ts": source(2),
          "packages/x/src/b.ts": "export const b = 1\n"
        },
        Effect.gen(function* () {
          const found = yield* sweepFiles(["packages/x/src/a.ts", "packages/x/src/b.ts"])
          return printed(render(SweepFinding.sweepSentence)(found))
        })
      )
      expect(said).toContain(
        `err: packages/x/src/a.ts  fn-return:check: 2 places where 0 are allowed, at lines 2, 3; write ${fnReturnSpec.instead}`
      )
      expect(A.join(said, "\n")).not.toContain("packages/x/src/b.ts")
      expect(said).toContain("out: 1 new breaks in 2 files")
    })
  )

  it.effect(
    "passes a file at exactly its exception, and refuses one above it or below it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const generator = 'export const f = Effect.fn("f")(function* () { return 1 })\n'
      const source = (count: number) => `import * as Effect from "effect/Effect"\n${Str.repeat(count)(generator)}`
      const spec = {
        ...fnReturnSpec,
        exceptions: [{ file: "packages/x/src/a.ts", places: 2, reason: "a test" }]
      }
      const run = (count: number) =>
        inTree(
          { "packages/x/src/a.ts": source(count) },
          Effect.gen(function* () {
            yield* onMain()
            const found = yield* listedLaw(spec)
            return printed(render(listedSentence(spec))(found))
          })
        )
      const exact = yield* run(2)
      const above = yield* run(3)
      const below = yield* run(1)
      expect(exact[0]).toMatch(/^out: fn-return:check OK/)
      expect(above).toContain(`err: packages/x/src/a.ts:2  ${fnReturnSpec.instead}`)
      expect(below).toContain(
        "err: packages/x/src/a.ts  holds 1 places, and its exception in fn-return:check's source allows 2: lower the exception to what it holds"
      )
    })
  )
})

// A real refusal for each shared command, beside a second copy that git ignores.
const violations = `// Read by internal/ledger.ts, beside it.
// hazard: a warning outside a function.
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Logger from "effect/Logger"
import * as Metric from "effect/Metric"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
export const stringify = (cause: unknown) => String(cause)
export const squashed = Cause.squash(Cause.fail(1))
export const silent = Effect.fail(1).pipe(Effect.ignore)
export const defect = Effect.die("no row")
export const bare = Effect.fn("bare")(function* () { return 1 })
export const empty = (xs: ReadonlyArray<number>) => xs.length === 0
export const has = (xs: ReadonlyArray<number>) => xs.includes(1)
export const logger = Logger.layer([Logger.consoleJson])
export const count = Metric.counter("a", { incremental: true })
export const attribute = Effect.annotateCurrentSpan("import.id", "x")
export const scope = Scope.make()
export class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}
export class Inline extends Context.Service<Inline, { readonly ready: boolean }>()("Inline") {}
`

it.effect(
  "runs every shared law and reports exactly what the separate rules report",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    expect(sharedTasks).toEqual([
      "cause-string:check",
      "comment-paths:check",
      "die:check",
      "dual:check",
      "empty-checks:check",
      "fn-return:check",
      "hazards:check",
      "loggers:check",
      "metrics:check",
      "module-headers:check",
      "native-arrays:check",
      "opaque-structs:check",
      "reporting:check",
      "runs:check",
      "schema-types:check",
      "scopes:check",
      "service-shape:check",
      "span-keys:check",
      "squash:check",
      "swallow:check"
    ])
    expect(sharedSpecs).toHaveLength(24)
    yield* inTree(
      {
        ".gitignore": "**/test/doc-examples/\n",
        "packages/x/test/doc-examples/Example.1.ts": violations,
        "packages/x/src/Broken.ts": violations,
        "packages/client/src/Browser.ts": "export const fork = Effect.runFork(Effect.void)",
        "packages/x/src/Login.ts": 'import * as S from "effect/Schema"\nconst Login = S.Struct({ password: S.String })',
        "packages/x/test/File.test.ts": "export const pair = (first: string, second: string) => first + second"
      },
      Effect.gen(function* () {
        yield* onMain()
        const separate = yield* Effect.forEach(
          sharedSpecs,
          (spec) => Effect.map(listedLaw(spec), A.map(listedSentence(spec))),
          { concurrency: 1 }
        )
        const together = yield* listedTogether(sharedSpecs)
        expect(together).toEqual(A.flatten(separate))
        const report = A.join(printed({ lines: together }), "\n")
        expect(report).not.toContain("doc-examples")
        for (const task of sharedTasks) expect(report).toContain(`err: ${task} FAIL`)
        expect(printed({ lines: together })).toContain(`err: packages/x/src/Login.ts:2  ${secretFieldsSpec.instead}`)
      })
    )
  })
)
