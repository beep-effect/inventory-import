import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { canMerge, deepMerge, isPlainObject } from "../../src/internal/deepMerge.ts"
import { $I } from "../../src/internal/identity.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
class Fields extends S.Opaque<Fields, { readonly brand: unique symbol }>()(
  S.Struct({ constructor: S.String, prototype: S.String, payload: S.Json }).pipe(
    $I.annotate("DeepMergeFields", { description: "Own constructor and prototype fields beside a JSON payload." })
  )
) {}
class Settings extends S.Class<Settings, { readonly brand: unique symbol }>("deepMerge.property/Settings")({
  port: S.Int,
  host: S.String
}) {
  static readonly decodeEffect = S.decodeEffect(this)
  readonly #secret = "ready"
  get secret(): string {
    return this.#secret
  }
  get address(): string {
    return `${this.host}:${this.port}`
  }
}
class Payload extends S.Opaque<Payload, { readonly brand: unique symbol }>()(
  S.Struct({ text: S.String, values: S.Array(S.Json) }).pipe(
    $I.annotate("DeepMergePayload", { description: "A text and a list of JSON values." })
  )
) {}
class Section extends S.Opaque<Section, { readonly brand: unique symbol }>()(
  S.Struct({ constructor: S.String, prototype: S.String, payload: Payload }).pipe(
    $I.annotate("DeepMergeSection", { description: "A section with own constructor and prototype fields." })
  )
) {}
class Document extends S.Opaque<Document, { readonly brand: unique symbol }>()(
  S.Struct({ section: Section, items: S.Array(S.Json) }).pipe(
    $I.annotate("DeepMergeDocument", { description: "A section beside a list of JSON items." })
  )
) {}
class SettingsFields extends S.Opaque<SettingsFields, { readonly brand: unique symbol }>()(
  S.Struct({ port: S.Int, host: S.String }).pipe(
    $I.annotate("DeepMergeSettingsFields", { description: "The encoded fields of the settings class." })
  )
) {}

const required: unique symbol = Symbol("required")
const higherOnly: unique symbol = Symbol("higher only")
const lowerOnly: unique symbol = Symbol("lower only")
const nested: unique symbol = Symbol("nested")
const protoLabel: unique symbol = Symbol("__proto__")

class NestedPriority extends S.Opaque<NestedPriority, { readonly brand: unique symbol }>()(
  S.Struct({
    priority: S.String,
    local: S.optionalKey(S.String),
    fallback: S.optionalKey(S.String)
  }).pipe(
    $I.annotate("DeepMergeNestedPriority", { description: "A priority with optional local and fallback values." })
  )
) {}
class SymbolSection extends S.Opaque<SymbolSection, { readonly brand: unique symbol }>()(
  S.Struct({ [nested]: NestedPriority }).pipe(
    $I.annotate("DeepMergeSymbolSection", { description: "A section keyed by a symbol." })
  )
) {}
class Symbols extends S.Opaque<Symbols, { readonly brand: unique symbol }>()(
  S.Struct({
    [required]: S.String,
    [higherOnly]: S.optionalKey(S.String),
    [lowerOnly]: S.optionalKey(S.String),
    [protoLabel]: S.String,
    constructor: S.String,
    prototype: S.String,
    section: SymbolSection
  }).pipe($I.annotate("DeepMergeSymbols", { description: "A document with symbol keys and own constructor fields." }))
) {
  static readonly decodeEffect = S.decodeEffect(Symbols)
  static readonly is = S.is(Symbols)
}

describe("deepMerge structural properties", () => {
  it.effect(
    "compatible self-cycles reuse the allocated result without mutating either input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const target: Record<PropertyKey, unknown> = R.singleton("priority", "higher")
      const source: Record<PropertyKey, unknown> = { priority: "lower", fallback: "base" }
      target.self = target
      source.self = source
      const actual = deepMerge(target, source)
      assert.notStrictEqual(actual, target)
      assert.notStrictEqual(actual, source)
      assert.strictEqual(actual.self, actual)
      assert.strictEqual(actual.priority, "higher")
      assert.strictEqual(actual.fallback, "base")
      assert.strictEqual(target.self, target)
      assert.strictEqual(source.self, source)
      assert.isFalse(R.has(target, "fallback"))
      assert.strictEqual(source.priority, "lower")
      const repeated = deepMerge(source)(target)
      assert.notStrictEqual(repeated, actual)
      assert.strictEqual(repeated.self, repeated)
    })
  )

  it.effect(
    "mutual cycles close over the corresponding result pair rather than a different ancestor",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const target: Record<string, unknown> = R.singleton("priority", "higher root")
      const targetChild: Record<string, unknown> = { priority: "higher child", parent: target }
      target.child = targetChild
      const source: Record<string, unknown> = { priority: "lower root", fallback: "root base" }
      const sourceChild: Record<string, unknown> = {
        priority: "lower child",
        fallback: "child base",
        parent: source
      }
      source.child = sourceChild
      const actual = deepMerge(target, source)
      const child = actual.child
      if (!isPlainObject(child)) return assert.fail("expected a merged child record")
      assert.notStrictEqual(child, actual)
      assert.notStrictEqual(child, targetChild)
      assert.notStrictEqual(child, sourceChild)
      assert.strictEqual(child.parent, actual)
      assert.strictEqual(actual.priority, "higher root")
      assert.strictEqual(actual.fallback, "root base")
      assert.strictEqual(child.priority, "higher child")
      assert.strictEqual(child.fallback, "child base")
      assert.strictEqual(target.child, targetChild)
      assert.strictEqual(targetChild.parent, target)
      assert.strictEqual(source.child, sourceChild)
      assert.strictEqual(sourceChild.parent, source)
      assert.isFalse(R.has(target, "fallback"))
      assert.isFalse(R.has(targetChild, "fallback"))
      assert.strictEqual(source.priority, "lower root")
      assert.strictEqual(sourceChild.priority, "lower child")
    })
  )

  it.effect.prop(
    "decoded classes stay atomic by identity with their private-field brands intact",
    [Arbitrary.schema(SettingsFields), Arbitrary.schema(SettingsFields)],
    Effect.fnUntraced(function* ([higherFields, lowerFields]): Effect.fn.Return<void, unknown, never> {
      const higher = yield* Settings.decodeEffect(higherFields)
      const lower = yield* Settings.decodeEffect(lowerFields)
      assert.isFalse(isPlainObject(higher))
      assert.isFalse(canMerge(higher, lower))
      assert.isFalse(canMerge(lower)(higher))
      assert.isFalse(canMerge(higher, higherFields))
      assert.isFalse(canMerge(higherFields, higher))
      const actual = deepMerge(higher, lower)
      assert.strictEqual(actual, higher)
      assert.instanceOf(actual, Settings)
      assert.strictEqual(actual.secret, "ready")
      assert.strictEqual(actual.address, higher.address)
      assert.strictEqual(deepMerge(lower)(higher), higher)
      assert.strictEqual(deepMerge(higher, lowerFields), higher)
      assert.strictEqual(deepMerge(higherFields, lower), higherFields)
      const nested = deepMerge({ section: higher }, { section: lower })
      assert.strictEqual(nested.section, higher)
      assert.strictEqual(nested.section.secret, "ready")
      assert.deepStrictEqual(SettingsFields.make({ port: higher.port, host: higher.host }), higherFields)
      assert.deepStrictEqual(SettingsFields.make({ port: lower.port, host: lower.host }), lowerFields)
      assert.strictEqual(lower.secret, "ready")
    }),
    runs
  )

  it.effect.prop(
    "own enumerable symbols from both inputs preserve schema validity, nested merging and target priority",
    [Arbitrary.schema(Fields), Arbitrary.schema(Fields)],
    Effect.fnUntraced(function* ([higherFields, lowerFields]): Effect.fn.Return<void, unknown, never> {
      const higherFieldsWithSymbols = {
        [required]: higherFields.constructor,
        [higherOnly]: higherFields.prototype,
        [protoLabel]: "safe",
        constructor: higherFields.constructor,
        prototype: higherFields.prototype,
        section: { [nested]: { priority: higherFields.constructor, local: higherFields.prototype } }
      }
      const lowerFieldsWithSymbols = {
        [required]: lowerFields.constructor,
        [lowerOnly]: lowerFields.prototype,
        [protoLabel]: "lower",
        constructor: lowerFields.constructor,
        prototype: lowerFields.prototype,
        section: { [nested]: { priority: lowerFields.constructor, fallback: lowerFields.prototype } }
      }
      const target = yield* Symbols.decodeEffect(higherFieldsWithSymbols)
      const source = yield* Symbols.decodeEffect(lowerFieldsWithSymbols)
      const actual = deepMerge(source)(target)
      assert.isTrue(Symbols.is(actual))
      assert.deepStrictEqual(
        actual,
        Symbols.make({
          [required]: higherFields.constructor,
          [higherOnly]: higherFields.prototype,
          [lowerOnly]: lowerFields.prototype,
          [protoLabel]: "safe",
          constructor: higherFields.constructor,
          prototype: higherFields.prototype,
          section: {
            [nested]: {
              priority: higherFields.constructor,
              local: higherFields.prototype,
              fallback: lowerFields.prototype
            }
          }
        })
      )
      assert.deepStrictEqual(deepMerge(target, source), actual)
      assert.deepStrictEqual(target, Symbols.make(higherFieldsWithSymbols))
      assert.deepStrictEqual(source, Symbols.make(lowerFieldsWithSymbols))
      assert.deepStrictEqual(Object.getOwnPropertyDescriptor(actual, required), {
        value: higherFields.constructor,
        writable: true,
        enumerable: true,
        configurable: true
      })
    }),
    runs
  )

  it.effect(
    "direct merging excludes non-enumerable keys on both inputs without reading them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const hidden = Symbol("hidden")
      const target: Record<PropertyKey, unknown> = R.singleton("priority", "higher")
      const source: Record<PropertyKey, unknown> = { priority: "lower", fallback: "base" }
      for (const record of [target, source]) {
        for (const key of ["hidden", hidden]) {
          Object.defineProperty(record, key, {
            get() {
              return assert.fail("must not read a non-enumerable getter")
            }
          })
        }
      }
      const actual = deepMerge(target, source)
      assert.deepStrictEqual(actual, { priority: "higher", fallback: "base" })
      assert.isFalse(R.has(actual, "hidden"))
      assert.isFalse(R.has(actual, hidden))
      assert.isTrue(R.has(target, hidden))
      assert.isTrue(R.has(source, hidden))
    })
  )

  it.effect(
    "only compatible plain-record prototypes merge, at the root and in nested sections",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const higher: Record<string, unknown> = { __proto__: null, local: "higher" }
      const lower: Record<string, unknown> = { __proto__: null, fallback: "base" }
      const plain = { fallback: "plain" }
      assert.isTrue(isPlainObject(higher))
      assert.isTrue(canMerge(higher, lower))
      assert.isFalse(canMerge(higher, plain))
      assert.isFalse(canMerge(plain, higher))
      const actual = deepMerge(higher, lower)
      assert.strictEqual(Object.getPrototypeOf(actual), null)
      assert.strictEqual(actual.local, "higher")
      assert.deepStrictEqual(Object.getOwnPropertyDescriptor(actual, "fallback"), {
        value: "base",
        writable: true,
        enumerable: true,
        configurable: true
      })
      assert.strictEqual(deepMerge(higher, plain), higher)
      assert.strictEqual(deepMerge(plain, higher), plain)
      assert.strictEqual(deepMerge({ section: higher }, { section: plain }).section, higher)
      assert.strictEqual(deepMerge({ section: plain }, { section: higher }).section, plain)
      assert.isFalse(R.has(higher, "fallback"))
      assert.isFalse(R.has(lower, "local"))
    })
  )

  it.effect(
    "self-merge filters a nested own __proto__ key while preserving ordinary fields and input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, never> {
      const payload: Record<string, unknown> = { ["__proto__"]: [], retained: "safe" }
      const value = { section: { constructor: "", prototype: "", payload }, items: [] }
      const once = deepMerge(value, value)
      assert.deepStrictEqual(once, {
        section: { constructor: "", prototype: "", payload: { retained: "safe" } },
        items: []
      })
      assert.strictEqual(Object.getPrototypeOf(once.section.payload), Object.prototype)
      assert.isFalse(R.has(once.section.payload, "__proto__"))
      assert.isTrue(R.has(payload, "__proto__"))
      assert.deepStrictEqual(R.get(payload, "__proto__"), O.some([]))
      assert.deepStrictEqual(deepMerge(once, value), once)
      assert.strictEqual(once.items, value.items)
    })
  )

  it.effect.prop(
    "self-merge is idempotent and preserves own constructor/prototype fields",
    [Arbitrary.schema(Document)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown, never> {
      assert.isTrue(isPlainObject(value))
      assert.isTrue(canMerge(value, value))
      const once = deepMerge(value, value)
      assert.deepStrictEqual(
        once,
        value,
        "Document holds arbitrary JSON only in arrays: merged records filter __proto__"
      )
      assert.deepStrictEqual(deepMerge(once, value), once)
      assert.strictEqual(once.items, value.items, "arbitrary JSON stays atomic inside arrays")
    }),
    runs
  )

  it.effect.prop(
    "nested own fields keep target priority while absent fields are filled, without mutating either input",
    [Arbitrary.schema(Fields), Arbitrary.schema(Fields)],
    Effect.fnUntraced(function* ([higher, lower]): Effect.fn.Return<void, unknown, never> {
      const target: Record<string, unknown> = R.singleton("section", {
        constructor: higher.constructor,
        payload: [higher.payload]
      })
      const source = {
        section: { constructor: lower.constructor, prototype: lower.prototype, payload: [lower.payload] },
        fallback: lower.payload
      }
      const actual = deepMerge(source)(target)
      assert.deepStrictEqual(actual, {
        section: { constructor: higher.constructor, prototype: lower.prototype, payload: [higher.payload] },
        fallback: lower.payload
      })
      assert.deepStrictEqual(target, { section: { constructor: higher.constructor, payload: [higher.payload] } })
      assert.deepStrictEqual(source, {
        section: { constructor: lower.constructor, prototype: lower.prototype, payload: [lower.payload] },
        fallback: lower.payload
      })
    }),
    runs
  )
})
