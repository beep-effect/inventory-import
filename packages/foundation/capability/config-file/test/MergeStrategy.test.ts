import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { NonEmptySources } from "@beep/config-file/MergeStrategy"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

class OwnFields extends S.Opaque<OwnFields, { readonly brand: unique symbol }>()(
  S.Struct({ constructor: S.String, prototype: S.String }).pipe(
    $I.annotate("MergeOwnFields", { description: "Own constructor and prototype fields." })
  )
) {}
class OwnDocument extends S.Opaque<OwnDocument, { readonly brand: unique symbol }>()(
  S.Struct({ constructor: S.String, prototype: S.String, port: S.Finite, section: OwnFields }).pipe(
    $I.annotate("MergeOwnDocument", { description: "A document with own constructor and prototype fields." })
  )
) {
  static readonly decodeEffect = S.decodeEffect(OwnDocument)
  static readonly is = S.is(OwnDocument)
}

const required: unique symbol = Symbol("required")
const higherOnly: unique symbol = Symbol("higher only")
const lowerOnly: unique symbol = Symbol("lower only")
const nested: unique symbol = Symbol("nested")

class NestedPriority extends S.Opaque<NestedPriority, { readonly brand: unique symbol }>()(
  S.Struct({
    priority: S.String,
    local: S.optionalKey(S.String),
    fallback: S.optionalKey(S.String)
  }).pipe($I.annotate("MergeNestedPriority", { description: "A priority with optional local and fallback values." }))
) {}
class SymbolSection extends S.Opaque<SymbolSection, { readonly brand: unique symbol }>()(
  S.Struct(R.singleton(nested, NestedPriority)).pipe(
    $I.annotate("MergeSymbolSection", { description: "A section keyed by a symbol." })
  )
) {}
class SymbolDocument extends S.Opaque<SymbolDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    [required]: S.String,
    [higherOnly]: S.optionalKey(S.String),
    [lowerOnly]: S.optionalKey(S.String),
    port: S.Int,
    section: SymbolSection
  }).pipe($I.annotate("MergeSymbolDocument", { description: "A document with symbol keys." }))
) {
  static readonly decodeEffect = S.decodeEffect(SymbolDocument)
  static readonly is = S.is(SymbolDocument)
}

class LayeredSection extends S.Opaque<LayeredSection, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String, retries: S.Finite }).pipe(
    $I.annotate("MergeLayeredSection", { description: "A named section with a retry count." })
  )
) {}
class LayeredDocument extends S.Opaque<LayeredDocument, { readonly brand: unique symbol }>()(
  S.Struct({ host: S.String, port: S.Finite, section: LayeredSection }).pipe(
    $I.annotate("MergeLayeredDocument", { description: "A host, a port and a section to merge in layers." })
  )
) {
  static readonly decodeEffect = S.decodeEffect(LayeredDocument)
  static readonly equivalence = S.toEquivalence(LayeredDocument)
}

describe("MergeStrategy.firstMatch", () => {
  it.effect(
    "returns the value of the first (highest-priority) source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.firstMatch<{ readonly port: number }>()
      const value = yield* strategy.resolve([
        { path: "/a/.apprc", resolver: "walk", value: { port: 1 } },
        { path: "/etc/apprc", resolver: "system", value: { port: 2 } }
      ])
      assert.deepStrictEqual(value, { port: 1 })
    })
  )
})

describe("MergeStrategy.layeredMerge", () => {
  it.effect(
    "merges compatible cyclic records successfully while keeping priority and inputs intact",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const higher: Record<string, unknown> = R.singleton("priority", "higher")
      const lower: Record<string, unknown> = { priority: "lower", fallback: "base" }
      higher.self = higher
      lower.self = lower
      const value = yield* MergeStrategy.layeredMerge<Record<string, unknown>>().resolve([
        { path: "/a", resolver: "walk", value: higher },
        { path: "/etc", resolver: "system", value: lower }
      ])
      assert.strictEqual(value.self, value)
      assert.strictEqual(value.priority, "higher")
      assert.strictEqual(value.fallback, "base")
      assert.notStrictEqual(value, higher)
      assert.notStrictEqual(value, lower)
      assert.strictEqual(higher.self, higher)
      assert.strictEqual(lower.self, lower)
      assert.isFalse(R.has(higher, "fallback"))
      assert.strictEqual(lower.priority, "lower")
    })
  )

  it.effect(
    "deep-merges with earlier sources winning on conflict",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<Record<string, unknown>>()
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: { port: 1, nested: { a: 1 } } },
        { path: "/etc", resolver: "system", value: { port: 2, host: "x", nested: { a: 9, b: 2 } } }
      ])
      assert.deepStrictEqual(value, { port: 1, host: "x", nested: { a: 1, b: 2 } })
    })
  )

  it.effect(
    "a single source merges to itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<Record<string, unknown>>()
      const value = yield* strategy.resolve([{ path: "/a", resolver: "walk", value: { port: 1 } }])
      assert.deepStrictEqual(value, { port: 1 })
    })
  )

  it.effect(
    "preserves validated own constructor and prototype fields, including nested fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const higher = yield* OwnDocument.decodeEffect({
        constructor: "higher constructor",
        prototype: "higher prototype",
        port: 3,
        section: { constructor: "higher nested constructor", prototype: "higher nested prototype" }
      })
      const lower = yield* OwnDocument.decodeEffect({
        constructor: "lower constructor",
        prototype: "lower prototype",
        port: 9,
        section: { constructor: "lower nested constructor", prototype: "lower nested prototype" }
      })
      const strategy = MergeStrategy.layeredMerge<OwnDocument>()
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: higher },
        { path: "/etc", resolver: "system", value: lower }
      ])
      assert.isTrue(OwnDocument.is(value))
      assert.deepStrictEqual(value, higher)
      assert.isTrue(R.has(value, "constructor"))
      assert.isTrue(R.has(value, "prototype"))
      assert.isTrue(R.has(value.section, "constructor"))
      assert.isTrue(R.has(value.section, "prototype"))
    })
  )

  it.effect(
    "copies lower-priority own constructor and prototype fields absent from the higher source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const higher = { port: 3, section: { constructor: "higher" } }
      const lower = {
        constructor: "lower constructor",
        prototype: "lower prototype",
        port: 9,
        section: { prototype: "lower" }
      }
      const strategy = MergeStrategy.layeredMerge<Record<string, unknown>>()
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: higher },
        { path: "/etc", resolver: "system", value: lower }
      ])
      if (!OwnDocument.is(value)) return assert.fail("merged fields must be schema-valid")
      assert.deepStrictEqual(
        value,
        OwnDocument.make({
          constructor: "lower constructor",
          prototype: "lower prototype",
          port: 3,
          section: { constructor: "higher", prototype: "lower" }
        })
      )
      assert.isTrue(R.has(value, "constructor"))
      assert.isTrue(R.has(value, "prototype"))
      assert.isTrue(R.has(value.section, "constructor"))
      assert.isTrue(R.has(value.section, "prototype"))
    })
  )

  it.effect(
    "keeps the highest-priority class intact without invoking inherited getters or setters",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      class Document {
        get prototype(): string {
          return assert.fail("must not read an inherited getter")
        }
        set prototype(_value: string) {
          assert.fail("must not invoke an inherited setter")
        }
      }
      const higher = new Document()
      const lower = new Document()
      Object.defineProperty(lower, "prototype", { value: "own data", enumerable: true })
      const strategy = MergeStrategy.layeredMerge<Document>()
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: higher },
        { path: "/etc", resolver: "system", value: lower }
      ])
      assert.instanceOf(value, Document)
      assert.strictEqual(value, higher)
      assert.isFalse(R.has(value, "prototype"))
      assert.isTrue(R.has(lower, "prototype"))
      assert.strictEqual(lower.prototype, "own data")
    })
  )

  it.effect(
    "copies plain-record own data without reading or invoking inherited accessors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const inherited = Symbol("inherited accessor")
      const check = Effect.gen(function* () {
        const higher: Record<string | symbol, unknown> = R.singleton("port", 1)
        const lower: Record<string | symbol, unknown> = { [inherited]: "own data", port: 2 }
        const value = yield* MergeStrategy.layeredMerge<Record<PropertyKey, unknown>>().resolve([
          { path: "/a", resolver: "walk", value: higher },
          { path: "/etc", resolver: "system", value: lower }
        ])
        assert.isTrue(R.has(value, inherited))
        assert.strictEqual(value[inherited], "own data")
        assert.deepStrictEqual(Object.getOwnPropertyDescriptor(value, inherited), {
          value: "own data",
          writable: true,
          enumerable: true,
          configurable: true
        })
        assert.isFalse(R.has(higher, inherited))
        assert.strictEqual(lower[inherited], "own data")
      })
      yield* Effect.acquireUseRelease(
        Effect.sync(() =>
          Object.defineProperty(Object.prototype, inherited, {
            get() {
              return assert.fail("must not read an inherited getter")
            },
            set(_value: unknown) {
              assert.fail("must not invoke an inherited setter")
            },
            configurable: true
          })
        ),
        () => check,
        () => Effect.sync(() => Reflect.deleteProperty(Object.prototype, inherited))
      )
    })
  )

  it.effect(
    "preserves schema-decoded symbols from both sources, priority and nested plain records",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const higher = yield* SymbolDocument.decodeEffect({
        [required]: "higher",
        [higherOnly]: "local",
        port: 1,
        section: R.singleton(nested, { priority: "higher", local: "local" })
      })
      const lower = yield* SymbolDocument.decodeEffect({
        [required]: "lower",
        [lowerOnly]: "base",
        port: 2,
        section: R.singleton(nested, { priority: "lower", fallback: "base" })
      })
      const value = yield* MergeStrategy.layeredMerge<SymbolDocument>().resolve([
        { path: "/a", resolver: "walk", value: higher },
        { path: "/etc", resolver: "system", value: lower }
      ])
      assert.isTrue(SymbolDocument.is(value))
      assert.deepStrictEqual(
        value,
        SymbolDocument.make({
          [required]: "higher",
          [higherOnly]: "local",
          [lowerOnly]: "base",
          port: 1,
          section: R.singleton(nested, { priority: "higher", local: "local", fallback: "base" })
        })
      )
      assert.deepStrictEqual(
        higher,
        SymbolDocument.make({
          [required]: "higher",
          [higherOnly]: "local",
          port: 1,
          section: R.singleton(nested, { priority: "higher", local: "local" })
        })
      )
      assert.deepStrictEqual(
        lower,
        SymbolDocument.make({
          [required]: "lower",
          [lowerOnly]: "base",
          port: 2,
          section: R.singleton(nested, { priority: "lower", fallback: "base" })
        })
      )
    })
  )

  it.effect(
    "excludes non-enumerable string and symbol keys without reading them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const hidden = Symbol("hidden")
      const higher: Record<string | symbol, unknown> = R.singleton("port", 1)
      const lower: Record<string | symbol, unknown> = { port: 2, host: "base" }
      for (const record of [higher, lower]) {
        for (const key of ["hidden", hidden]) {
          Object.defineProperty(record, key, {
            get() {
              return assert.fail("must not read a non-enumerable getter")
            }
          })
        }
      }
      const value = yield* MergeStrategy.layeredMerge<Record<PropertyKey, unknown>>().resolve([
        { path: "/a", resolver: "walk", value: higher },
        { path: "/etc", resolver: "system", value: lower }
      ])
      assert.deepStrictEqual(value, { port: 1, host: "base" })
      assert.isFalse(R.has(value, hidden))
      assert.isFalse(R.has(value, "hidden"))
      assert.isTrue(R.has(higher, hidden))
      assert.isTrue(R.has(lower, hidden))
    })
  )

  it.effect(
    "does not merge across a non-object value: higher priority wins whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<unknown>()
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: 5 },
        { path: "/etc", resolver: "system", value: { port: 2 } }
      ])
      assert.strictEqual(value, 5)
    })
  )

  it.effect(
    "does not merge arrays element-wise: higher priority replaces",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<Record<string, unknown>>()
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: { xs: [1] } },
        { path: "/etc", resolver: "system", value: { xs: [2, 3] } }
      ])
      assert.deepStrictEqual(value, { xs: [1] })
    })
  )

  it.effect(
    "ignores inherited and __proto__ keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<Record<string, unknown>>()
      const malicious = Result.getOrThrow(UnknownValue.FromJson.decodeUnknownResult(`{"__proto__":{"polluted":true}}`))
      if (!P.isObject(malicious)) return assert.fail("expected a JSON object")
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: { ok: 1 } },
        { path: "/etc", resolver: "system", value: malicious }
      ])
      assert.strictEqual(
        Object.getPrototypeOf(value),
        Object.prototype,
        "the attack repoints the merged value's own prototype, which a fresh literal never observes"
      )
      assert.isUndefined(value.polluted)
      const empty: Record<string, unknown> = {}
      assert.isUndefined(empty.polluted, "defense in depth: the shared Object.prototype is untouched too")
    })
  )
})

describe("MergeStrategy.layeredMerge: value identity", () => {
  class Doc extends S.Class<Doc, { readonly brand: unique symbol }>("Doc")({ port: S.Finite, host: S.String }) {
    static readonly decodeEffect = S.decodeEffect(this)
    readonly #secret = "ready"
    get secret(): string {
      return this.#secret
    }
    get origin(): string {
      return `http://${this.host}:${this.port}`
    }
  }

  it.effect(
    "preserves the document's class instance and its prototype getters",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<Doc>()
      const higher = yield* Doc.decodeEffect({ port: 1, host: "a" })
      const lower = yield* Doc.decodeEffect({ port: 2, host: "b" })
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: higher },
        { path: "/etc", resolver: "system", value: lower }
      ])
      assert.instanceOf(value, Doc, "load declares Effect<A>, so a structurally equal POJO would be a lie")
      assert.strictEqual(value, higher)
      assert.strictEqual(value.secret, "ready")
      assert.strictEqual(value.origin, "http://a:1")
      assert.strictEqual(lower.secret, "ready")
    })
  )

  it.effect(
    "keeps decoded private-field brands and identity for a single source and nested instances",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const higher = yield* Doc.decodeEffect({ port: 1, host: "a" })
      const lower = yield* Doc.decodeEffect({ port: 2, host: "b" })
      const single = yield* MergeStrategy.layeredMerge<Doc>().resolve([{ path: "/a", resolver: "walk", value: higher }])
      assert.strictEqual(single, higher)
      assert.strictEqual(single.secret, "ready")
      const nested = yield* MergeStrategy.layeredMerge<{ readonly section: Doc }>().resolve([
        { path: "/a", resolver: "walk", value: { section: higher } },
        { path: "/etc", resolver: "system", value: { section: lower } }
      ])
      assert.strictEqual(nested.section, higher)
      assert.strictEqual(nested.section.secret, "ready")
    })
  )

  it.effect(
    "a nested Date is atomic: higher priority wins it whole, never spread",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<{ readonly at: Date }>()
      const hi = DateTime.toDateUtc(DateTime.makeUnsafe("2020-01-01T00:00:00.000Z"))
      const lo = DateTime.toDateUtc(DateTime.makeUnsafe("2021-01-01T00:00:00.000Z"))
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: { at: hi } },
        { path: "/etc", resolver: "system", value: { at: lo } }
      ])
      assert.instanceOf(value.at, Date)
      assert.strictEqual(value.at.toISOString(), "2020-01-01T00:00:00.000Z")
    })
  )

  it.effect(
    "a nested class instance is atomic: higher priority wins it whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      class Section extends S.Class<Section, { readonly brand: unique symbol }>("Section")({
        a: S.Finite,
        b: S.Finite
      }) {}
      const strategy = MergeStrategy.layeredMerge<{ readonly db: Section }>()
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: { db: Section.make({ a: 1, b: 1 }) } },
        { path: "/etc", resolver: "system", value: { db: Section.make({ a: 9, b: 9 }) } }
      ])
      assert.instanceOf(value.db, Section)
      assert.deepStrictEqual({ a: value.db.a, b: value.db.b }, { a: 1, b: 1 })
    })
  )

  it.effect(
    "a nested HashMap is atomic",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<{ readonly m: HashMap.HashMap<string, number> }>()
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: { m: HashMap.make(["k", 1]) } },
        { path: "/etc", resolver: "system", value: { m: HashMap.make(["k", 2], ["extra", 3]) } }
      ])
      assert.isTrue(HashMap.isHashMap(value.m))
      assertSome(value.m.pipe(HashMap.get("k")), 1)
      assertNone(value.m.pipe(HashMap.get("extra")))
    })
  )
})

describe("MergeStrategy.layeredMerge: prototype pollution via the higher-priority source", () => {
  it.effect(
    "a hostile __proto__ on the HIGHER-priority document cannot reassign the result's prototype",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<Record<string, unknown>>()
      const hostile = Result.getOrThrow(
        UnknownValue.FromJson.decodeUnknownResult(`{"ok":1,"__proto__":{"polluted":true}}`)
      )
      if (!P.isObject(hostile)) return assert.fail("expected a JSON object")
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: hostile },
        { path: "/etc", resolver: "system", value: { other: 2 } }
      ])

      const proto: unknown = Object.getPrototypeOf(value)
      assert.strictEqual(
        proto,
        Object.prototype,
        "deepMerge takes the highest-priority document as target; its prototype must not be attacker-controlled"
      )
      assert.isUndefined(value.polluted)
      const empty: Record<string, unknown> = {}
      assert.isUndefined(empty.polluted)
    })
  )

  it.effect(
    "a hostile __proto__ nested under a key absent from the target stays inert",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const strategy = MergeStrategy.layeredMerge<Record<string, unknown>>()
      const lower = Result.getOrThrow(
        UnknownValue.FromJson.decodeUnknownResult(`{"section":{"__proto__":{"polluted":true}}}`)
      )
      if (!P.isObject(lower)) return assert.fail("expected a JSON object")
      const value = yield* strategy.resolve([
        { path: "/a", resolver: "walk", value: { ok: 1 } },
        { path: "/etc", resolver: "system", value: lower }
      ])

      const section = value.section
      if (!P.isObject(section)) return assert.fail("expected a section object")
      assert.strictEqual(
        Object.getPrototypeOf(section),
        Object.prototype,
        "section exists only on the lower-priority source, so it is copied wholesale"
      )
      assert.isUndefined(section.polluted)
      const empty: Record<string, unknown> = {}
      assert.isUndefined(empty.polluted)
    })
  )
})

describe("MergeStrategy schema properties", () => {
  it.effect.prop(
    "layeredMerge over two complete decoded documents equals the higher-priority one; firstMatch picks it",
    [Arbitrary.schema(LayeredDocument), Arbitrary.schema(LayeredDocument)],
    Effect.fnUntraced(function* ([higher, lower]): Effect.fn.Return<void, unknown, never> {
      const sources: NonEmptySources<LayeredDocument> = [
        { path: "/a", resolver: "walk", value: higher },
        { path: "/etc", resolver: "system", value: lower }
      ]
      const merged = yield* MergeStrategy.layeredMerge<LayeredDocument>().resolve(sources)
      assert.isTrue(LayeredDocument.equivalence(merged, higher))
      const value1 = yield* LayeredDocument.decodeEffect(merged)
      assert.deepStrictEqual(value1, merged)
      const resolved = yield* MergeStrategy.firstMatch<LayeredDocument>().resolve(sources)
      assert.strictEqual(resolved, higher)
    }),
    { arbitrary: fcRuns(100) }
  )
})
