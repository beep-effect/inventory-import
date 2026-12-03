/**
 * The run time of `../../Identity.ts`, attacked: every assertion states what the design does today, so a test that
 * fails means the design changed. Findings are numbered as in the lane's report.
 *
 * @packageDocumentation
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as OpenApi from "effect/http-api/OpenApi"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { describeDocument } from "../../../../../apps/inventory/src/api/v1/Document.rules.ts"
import * as Identity from "../../Identity.ts"
import { $I } from "../../internal/identity.ts"
import { Counted, shelfCodeForm } from "../../scenarios.ts"
import { carried, kinds, ownKeyTexts } from "./census.ts"

const idOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)
const descriptionOf = (schema: S.Top): string | undefined => SchemaAST.resolveDescription(schema.ast)

/** The list in `../../Identity.ts`, copied: the module does not export it. */
const writtenProtocol: ReadonlyArray<PropertyKey> = [
  "~effect/Schema/Schema",
  "annotate",
  "annotateKey",
  "ast",
  "check",
  "make",
  "makeEffect",
  "makeOption",
  "pipe",
  "rebuild"
]

/** `keepStatics` of `../../Identity.ts` with the list given, to show what each entry of the list is for. */
const keepStaticsWith = (protocol: ReadonlyArray<PropertyKey>, source: S.Top, rebuilt: S.Top): S.Top => {
  for (const key of Reflect.ownKeys(source)) {
    if (A.contains(protocol, key) || Reflect.getOwnPropertyDescriptor(rebuilt, key) !== undefined) continue
    const descriptor = Reflect.getOwnPropertyDescriptor(source, key)
    if (descriptor !== undefined) Reflect.defineProperty(rebuilt, key, descriptor)
  }
  return rebuilt
}

const sortedTexts = (keys: ReadonlyArray<PropertyKey>): ReadonlyArray<string> =>
  A.sort(A.map(keys, String), (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0))

describe("1. keepStatics over every kind the repository annotates", () => {
  it("carries nothing over for every Effect kind: Effect's rebuild already owns each own key of the source", () => {
    const copiedByKind = R.fromEntries(
      A.map(kinds, (kind) => {
        const source = kind.build()
        return [kind.name, carried(writtenProtocol, source, source.annotate({ description: "d" }))] as const
      })
    )
    const expected = R.fromEntries(A.map(kinds, (kind) => [kind.name, [] as ReadonlyArray<string>] as const))
    expect(copiedByKind).toEqual({
      ...expected,
      // The one kind whose statics Effect's rebuild drops: `toTaggedUnion` assigns them onto the union in place.
      "S.toTaggedUnion": ["tag", "cases", "discriminants", "isAnyOf", "guards", "match", "matchOrElse"]
    })
  })

  it("so no static of Effect's own is stale: `fields`, `members`, `schema`, `from`, `value` are Effect's, unchanged", () => {
    const struct = S.Struct({ a: S.Finite })
    const annotated = pipe(struct, $I.annotate("S1", { description: "d" }))
    expect(annotated.fields).toBe(struct.fields) // the same object: annotate never changes an inner schema
    const branded = S.String.pipe(S.brand("Code"))
    expect(pipe(branded, $I.annotate("S2", { description: "d" })).schema).toBe(branded.schema)
    // A static that re-exposes the schema itself would be stale; none of Effect's kinds has one (census above).
  })

  it("LiteralKit keeps its statics by its own `rebuild`, before the composer's copy runs", () => {
    const kit = LiteralKit(["a", "b"])
    expect(Reflect.getOwnPropertyDescriptor(kit, "rebuild")).toBeDefined()
    const plain = kit.annotate({ description: "Effect's own annotate" })
    expect(plain.Enum.a).toBe("a")
    // Its statics are non-configurable on both sides; the composer never needs to define one.
    expect(Reflect.getOwnPropertyDescriptor(plain, "Enum")?.configurable).toBe(false)
  })

  it("keeps the source's statics for every kind: every own key of the source is on the annotated schema", () => {
    const missing = A.flatMap(kinds, (kind) => {
      const source = kind.build()
      const annotated = $I.annotate(source, "Kind", { description: "d" })
      return A.map(
        A.filter(Reflect.ownKeys(source), (key) => !Reflect.has(annotated, key)),
        (key) => `${kind.name}.${String(key)}`
      )
    })
    expect(missing).toEqual([])
  })
})

describe("2. the protocol list", () => {
  it("only make, makeEffect and makeOption are load-bearing: the rest are never own keys a rebuilt lacks", () => {
    const struct = S.Struct({ a: S.Finite })
    // Effect's prototype caches each on first read as an own data property bound to the schema it was read on.
    expect(Reflect.getOwnPropertyDescriptor(struct, "make")).toBeUndefined()
    const make = struct.make
    expect(Reflect.getOwnPropertyDescriptor(struct, "make")?.value).toBe(make)

    // Without "make" in the list, the annotated schema would take the source's cached `make`: the old schema's.
    const stale = keepStaticsWith(
      A.filter(writtenProtocol, (key) => key !== "make"),
      struct,
      struct.annotate({ identifier: "@inventory/probe/New" })
    )
    expect(Reflect.get(stale, "make")).toBe(make)

    // With the written list it is skipped, and the annotated schema reads its own.
    const kept = $I.annotate(struct, "New", { description: "d" })
    expect(kept.make).not.toBe(make)

    // The other seven entries never matter: the rebuilt schema always owns `ast`, and the rest live on Effect's
    // prototype, which is no source's own key.
    const ownOnSomeSource = A.filter(writtenProtocol, (key) =>
      A.some(kinds, (kind) => {
        const source = kind.build()
        // Read every cached member so each is own if it can be.
        void source.make
        void source.makeEffect
        void source.makeOption
        return Reflect.getOwnPropertyDescriptor(source, key) !== undefined
      })
    )
    expect(sortedTexts(ownOnSomeSource)).toEqual(["ast", "make", "makeEffect", "makeOption", "rebuild"])
  })

  it("matches Effect 4.2.0's prototype exactly: a member Effect adds there makes this fail", () => {
    // The written list is Effect's schema prototype and `ast`. If Effect adds a member to its prototype (another
    // cached getter), this fails loudly, and the list (or the fix in ./fixed, which needs no list) is revisited.
    const prototype: object = Object.getPrototypeOf(S.String)
    expect(sortedTexts([...Reflect.ownKeys(prototype), "ast"])).toEqual(sortedTexts(writtenProtocol))
  })

  it("every member Effect caches on a schema by reading it is in the list (the drift test, for every kind)", () => {
    const cachedByRead = A.dedupe(
      A.flatMap(kinds, (kind) => {
        const source = kind.build()
        const before = ownKeyTexts(source)
        let level: object | null = Object.getPrototypeOf(source)
        // Up to, not into, the language's own prototypes (a function's `caller` getter refuses to be read).
        while (level !== null && level !== Function.prototype && level !== Object.prototype) {
          for (const key of Reflect.ownKeys(level)) {
            const descriptor = Reflect.getOwnPropertyDescriptor(level, key)
            if (descriptor?.get !== undefined) Reflect.get(source, key)
          }
          level = Object.getPrototypeOf(level)
        }
        return A.filter(ownKeyTexts(source), (key) => !A.contains(before, key))
      })
    )
    expect(A.every(cachedByRead, (key) => A.contains(writtenProtocol, key))).toBe(true)
    expect(sortedTexts(cachedByRead)).toEqual(["make", "makeEffect", "makeOption"])
  })
})

class Member extends S.Class<Member, { readonly brand: unique symbol }>($I.id("Member"))(
  { name: S.String },
  { description: "A member" }
) {}

// A struct with a static of its own, which Effect's rebuild does not carry: what a helper attached to a schema looks
// like (LiteralKit attaches its statics the same way, but also re-attaches them in its own `rebuild`).
const withHelper = Object.assign(S.Struct({ n: S.Finite }), { helper: "kept by the struct" })

class Helped extends S.Opaque<Helped, { readonly brand: unique symbol }>()(withHelper) {}

describe("3. a class through annotate: its statics are on the class it extends, never its own", () => {
  it("an S.Class owns only length, name and prototype, so nothing is carried over", () => {
    expect(ownKeyTexts(Member)).toEqual(["length", "name", "prototype"])
  })

  it("S.Class: the type says `fields` and `identifier` are there; at run time they are not", () => {
    const annotated = $I.annotate(Member, "Renamed", { description: "d" })
    // These two lines compile: `Annotated<typeof Member>` keeps every static of the class.
    const fields: typeof Member.fields | undefined = annotated.fields
    const identifier: string | undefined = annotated.identifier
    expect(fields).toBeUndefined()
    expect(identifier).toBeUndefined()
    expect(idOf(annotated)).toBe("@inventory/probe/Renamed")
    expect(Reflect.get(annotated, "extend")).toBeUndefined()
  })

  it("S.Opaque over a struct with a static: the type says the static is there; at run time it is not", () => {
    expect(Helped.helper).toBe("kept by the struct") // inherited from the struct the class extends
    expect(Reflect.getOwnPropertyDescriptor(Helped, "helper")).toBeUndefined()
    const annotated = $I.annotate(Helped, "Helped", { description: "d" })
    const helper: string | undefined = annotated.helper // compiles
    expect(helper).toBeUndefined()
    // Effect's own statics survive: the rebuild reads the struct's options through the prototype.
    expect(R.keys(annotated.fields)).toEqual(["n"])
  })
})

describe("4. the identifier through Effect's combinators, by Effect's own rules", () => {
  const Word = pipe(S.String, $I.annotate("Word", { description: "A word" }))

  it("kept by brand, withConstructorDefault, annotateEncoded, annotateKey and as the target of decodeTo", () => {
    expect(idOf(Word.pipe(S.brand("W")))).toBe("@inventory/probe/Word")
    expect(idOf(Word.pipe(S.withConstructorDefault(Effect.succeed("x"))))).toBe("@inventory/probe/Word")
    expect(idOf(Word.pipe(S.annotateEncoded({ description: "e" })))).toBe("@inventory/probe/Word")
    expect(idOf(Word.pipe(S.annotateKey({ description: "k" })))).toBe("@inventory/probe/Word")
    expect(idOf(S.String.pipe(S.decodeTo(Word)))).toBe("@inventory/probe/Word")
  })

  it("dropped by a later .check: Effect reads the last check's annotations, and the new check has none", () => {
    const checked = Word.check(S.isNonEmpty())
    expect(idOf(checked)).toBeUndefined()
    expect(descriptionOf(checked)).toBeUndefined()
    // The scenarios' order (check first, then annotate) is the one that holds.
    expect(idOf(Counted)).toBe("@inventory/probe/Counted")
  })

  it("dropped by S.optional, S.NullOr and as the source of decodeTo: each is a new node", () => {
    expect(idOf(S.optional(Word))).toBeUndefined()
    expect(idOf(S.NullOr(Word))).toBeUndefined()
    expect(idOf(Word.pipe(S.decodeTo(S.String)))).toBeUndefined()
  })

  it("annotate twice with two names: the second name wins, an earlier key the second does not set stays", () => {
    const twice = Word.pipe(
      $I.annotate("First", { description: "first", examples: ["a"] }),
      $I.annotate("Second", { description: "second" })
    )
    expect(idOf(twice)).toBe("@inventory/probe/Second")
    expect(descriptionOf(twice)).toBe("second")
    expect(twice.ast.annotations?.examples).toEqual(["a"])
  })

  it("a named check names every schema it ends: two different schemas share one identifier", () => {
    const short = S.String.check(shelfCodeForm)
    const bounded = S.String.check(S.isMaxLength(9), shelfCodeForm)
    expect(idOf(short)).toBe("@inventory/probe/ShelfCodeForm")
    expect(idOf(bounded)).toBe("@inventory/probe/ShelfCodeForm")
    const document = S.toJsonSchemaDocument(S.Struct({ a: short, b: bounded }))
    expect(R.keys(document.definitions)).toEqual([
      "@inventory/probe/ShelfCodeForm",
      "@inventory/probe/ShelfCodeForm_1"
    ])
  })
})

describe("5. odd sources", () => {
  it("a getter static is carried as a getter, and its `this` is then the annotated schema", () => {
    const source = S.Struct({ a: S.Finite })
    Reflect.defineProperty(source, "self", {
      get(this: unknown) {
        return this
      },
      enumerable: true,
      configurable: true
    })
    const annotated = $I.annotate(source, "WithGetter", { description: "d" })
    expect(Reflect.getOwnPropertyDescriptor(annotated, "self")?.get).toBeDefined()
    expect(Reflect.get(annotated, "self")).toBe(annotated)
  })

  it("a frozen source: annotate works, the result is not frozen, and the carried statics keep their flags", () => {
    const union = S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", {})]).pipe(S.toTaggedUnion("_tag"))
    void union.make // cached before freezing: Effect's getter writes on first read, which a frozen object refuses
    Object.freeze(union)
    const annotated = $I.annotate(union, "Frozen", { description: "d" })
    expect(Object.isFrozen(annotated)).toBe(false)
    expect(Reflect.getOwnPropertyDescriptor(annotated, "cases")?.writable).toBe(false)
    expect(Reflect.getOwnPropertyDescriptor(annotated, "cases")?.configurable).toBe(false)
    expect(R.keys(annotated.cases)).toEqual(["A", "B"])
  })

  it("a frozen source never read for `make` refuses Effect's own cache; the annotated one does not", () => {
    const frozen = Object.freeze(S.Struct({ a: S.Finite }))
    expect(() => frozen.make).toThrow(TypeError)
    expect($I.annotate(frozen, "Thawed", { description: "d" }).make({ a: 1 })).toEqual({ a: 1 })
  })

  it("every schema is a function at run time; its own length, name and prototype are never carried over", () => {
    const source = S.String
    const annotated = $I.annotate(source, "Fn", { description: "d" })
    expect(typeof annotated).toBe("function")
    expect(Reflect.getOwnPropertyDescriptor(annotated, "prototype")?.value).not.toBe(
      Reflect.getOwnPropertyDescriptor(source, "prototype")?.value
    )
  })

  it("a rebuild that hands back an object taking no new key: the static is silently missing", () => {
    const source = S.Struct({ a: S.Finite })
    const upstream = source.rebuild
    Reflect.defineProperty(source, "rebuild", {
      value(this: S.Top, ast: SchemaAST.Objects) {
        return Object.preventExtensions(upstream.call(this, ast))
      }
    })
    Reflect.defineProperty(source, "extra", { value: 1, enumerable: true })
    const annotated = $I.annotate(source, "Sealed", { description: "d" })
    expect(Reflect.get(annotated, "extra")).toBeUndefined()
  })
})

describe("6. named()", () => {
  it("reads a getter once, at the call: the record holds its value, not the getter", () => {
    let reads = 0
    const extras = {
      get description() {
        reads += 1
        return `read ${reads}`
      }
    }
    const record = $I.named("Lazy", extras)
    expect(Reflect.getOwnPropertyDescriptor(record, "description")?.value).toBe("read 1")
    expect(record.description).toBe("read 1")
  })

  it("a frozen record is copied: the result is not frozen", () => {
    const record = $I.named("Frozen", Object.freeze({ description: "d" }))
    expect(Object.isFrozen(record)).toBe(false)
  })

  it("an identifier slipped in at run time is overwritten by the composer's", () => {
    // The type refuses `identifier`; a value built elsewhere can still carry one at run time.
    const smuggled = { description: "d" }
    Reflect.defineProperty(smuggled, "identifier", { value: "@elsewhere/X", enumerable: true })
    expect(smuggled).toEqual({ description: "d", identifier: "@elsewhere/X" })
    expect($I.named("Mine", smuggled).identifier).toBe("@inventory/probe/Mine")
    expect(idOf($I.annotate(S.String, "Mine", smuggled))).toBe("@inventory/probe/Mine")
  })
})

describe("7. nameOf", () => {
  it("answers an empty name for an empty text or a trailing /, and the last part of a package name", () => {
    expect(Identity.nameOf("")).toBe("")
    expect(Identity.nameOf("@inventory/probe/")).toBe("")
    expect(Identity.nameOf("Role")).toBe("Role")
    expect(Identity.nameOf("@inventory/probe")).toBe("probe")
  })
})

describe("8. what consumers make of `@` and `/`", () => {
  const Shelf = S.Struct({ code: S.String }).pipe($I.annotate("Shelf", { description: "A shelf" }))
  const Store = S.Struct({ shelves: S.Array(Shelf), main: Shelf }).pipe(
    $I.annotate("Store", { description: "A store" })
  )

  it("JSON Schema: the identifier is the $defs key as written, and the $ref escapes / as ~1 (RFC 6901)", () => {
    const document = S.toJsonSchemaDocument(Store)
    expect(document.schema).toEqual({ $ref: "#/$defs/@inventory~1probe~1Store" })
    expect(R.keys(document.definitions)).toEqual(["@inventory/probe/Shelf", "@inventory/probe/Store"])
  })

  it.effect("OpenAPI, built as apps/inventory/src/api does: components stay long, the app's rule shortens none", () =>
    Effect.gen(function* () {
      const $Web = Identity.make("@inventory/access-web")
      const Seat = S.Struct({ n: S.Finite }).pipe($Web.annotate("Seat", { description: "A seat" }))
      class Api extends HttpApi.make("probe")
        .add(
          HttpApiGroup.make("store")
            .add(HttpApiEndpoint.get("get", "/store", { success: Store }))
            .add(HttpApiEndpoint.get("seat", "/seat", { success: Seat }))
        )
        .annotate(OpenApi.Transform, describeDocument) {}
      const spec = OpenApi.fromApi(Api)
      expect(sortedTexts(R.keys(spec.components.schemas))).toEqual([
        "_inventory_access-web_Seat",
        "_inventory_probe_Shelf",
        "_inventory_probe_Store"
      ])
      // Every key passes OpenAPI's rule; only the reader's view is long.
      expect(A.every(R.keys(spec.components.schemas), (key) => /^[a-zA-Z0-9._-]+$/.test(key))).toBe(true)
    })
  )

  it("OpenAPI AdditionalSchemas: the identifier is used unsanitized, and Effect refuses the key", () => {
    class Extra extends HttpApi.make("extra")
      .add(HttpApiGroup.make("g").add(HttpApiEndpoint.get("get", "/", { success: S.String })))
      .annotate(HttpApi.AdditionalSchemas, [Shelf]) {}
    expect(() => OpenApi.fromApi(Extra)).toThrow("Invalid component schema key: @inventory/probe/Shelf")
  })

  it.effect("a decode error says the whole identifier to whoever reads it", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(S.decodeUnknownEffect(Store)({ shelves: [], main: 1 }))
      expect(error.message).toBe('Expected @inventory/probe/Shelf\n  at ["main"]')
    })
  )

  it.effect("XML: the root element is sanitized, the identifier kept as an attribute", () =>
    Effect.gen(function* () {
      const xml = yield* S.toEncoderXml(Shelf)({ code: "A" })
      expect(xml).toBe('<__inventory_probe_Shelf data-name="@inventory/probe/Shelf">\n  <code>A</code>\n</__inventory_probe_Shelf>')
    })
  )

  it("nameOf on a component name: no / is left, so the whole sanitized key comes back", () => {
    expect(Identity.nameOf("_inventory_probe_Shelf")).toBe("_inventory_probe_Shelf")
    expect(O.some(Identity.nameOf("@inventory/probe/Shelf"))).toEqual(O.some("Shelf"))
  })
})
