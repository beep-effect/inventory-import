import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertExitSuccess, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { Person } from "@beep/package-json/Person"

import { fcRuns } from "./support/fcRuns.ts"
import { JsonRecord } from "./support/fixtureText.ts"

describe("Person — own __proto__ extension fidelity", () => {
  it.effect(
    "both object codecs preserve an own data key through a modeled-field edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const text = '{"name":"Ada","__proto__":{"keep":1},"team":"docs"}'
      const input = yield* JsonRecord.FromJson.decodeEffect(text)
      assert.isTrue(R.has(input, "__proto__"))
      for (const codec of [Person.schema, Person.FromValue] as const) {
        const person = yield* codec.decodeEffect(input)
        const rest = person.rest
        assertDefined(rest)
        assert.isTrue(R.has(rest, "__proto__"))
        assertSome(R.get(rest, "__proto__"), { keep: 1 })
        assert.strictEqual(Object.getPrototypeOf(rest), Object.prototype)
        assert.deepStrictEqual(R.keys(rest), ["__proto__", "team"])
        const rawEncoded = yield* codec.encodeEffect(person)
        const serialized = yield* JsonRecord.FromJson.encodeUnknownEffect(rawEncoded)
        assert.strictEqual(serialized, text)
        Object.assign(person, { name: "Grace" } satisfies Partial<Person>)
        const encoded = yield* codec.encodeEffect(person)
        assertTrue(P.isObject(encoded))
        assert.isTrue(R.has(encoded, "__proto__"))
        assertSome(R.get(encoded, "__proto__"), { keep: 1 })
        assert.strictEqual(Object.getPrototypeOf(encoded), Object.prototype)
        assert.deepStrictEqual(encoded, { ...input, name: "Grace" })
      }
    })
  )
})

describe("Person.FromString", () => {
  it.effect(
    "parses the Name <email> (url) shorthand",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromString.decodeEffect("Jane Doe <jane@x.com> (https://x.com)")
      assert.strictEqual(person.name, "Jane Doe")
      assert.strictEqual(person.email, "jane@x.com")
      assert.strictEqual(person.url, "https://x.com")
      const encoded = yield* Person.FromString.encodeUnknownEffect(person)
      assert.strictEqual(encoded, "Jane Doe <jane@x.com> (https://x.com)")
    })
  )

  it.effect(
    "parses a bare name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromString.decodeEffect("Solo")
      assert.strictEqual(person.name, "Solo")
      assert.isUndefined(person.email)
    })
  )
})

describe("Person.FromValue", () => {
  it.effect(
    "accepts the structured object form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect({ name: "Bob", email: "b@x.com" })
      assert.strictEqual(person.name, "Bob")
      assert.strictEqual(person.email, "b@x.com")
      const encoded = yield* Person.FromValue.encodeUnknownEffect(person)
      assert.deepStrictEqual(encoded, {
        name: "Bob",
        email: "b@x.com"
      })
    })
  )

  it.effect(
    "accepts the shorthand string form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect("Ann <a@x.com>")
      assert.strictEqual(person.name, "Ann")
      assert.strictEqual(person.email, "a@x.com")
    })
  )
})

describe("Person wire-form preservation (a formatter must not rewrite legal input into an equivalent encoding)", () => {
  const roundTrip = (input: unknown) =>
    Effect.flatMap(Person.FromValue.decodeUnknownEffect(input), (person) =>
      Person.FromValue.encodeUnknownEffect(person)
    )

  it.effect(
    "re-encodes the shorthand string as a string, not an object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* roundTrip("Ann Lee <ann@x.dev> (https://x.dev)")
      assert.strictEqual(encoded, "Ann Lee <ann@x.dev> (https://x.dev)")
    })
  )

  it.effect(
    "re-encodes a bare-name shorthand as a string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* roundTrip("Solo")
      assert.strictEqual(encoded, "Solo")
    })
  )

  it.effect(
    "replays unusual-but-legal shorthand spacing and ordering verbatim",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* roundTrip("Ann  (https://x.dev)  <ann@x.dev>")
      assert.strictEqual(
        encoded,
        "Ann  (https://x.dev)  <ann@x.dev>",
        "the canonical serializer emits neither this order nor these spaces, so only verbatim replay matches"
      )
    })
  )

  it.effect(
    "keeps unknown keys on the object form instead of dropping them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* roundTrip({ name: "Dee", twitter: "@dee" })
      assert.deepStrictEqual(encoded, { name: "Dee", twitter: "@dee" })
    })
  )

  it.effect(
    "preserves the key order of the object form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* roundTrip({ email: "e@x.dev", name: "Eve" })
      assertTrue(P.isObject(encoded))
      assert.deepStrictEqual(R.keys(encoded), ["email", "name"])
    })
  )

  it.effect(
    "re-encodes a hand-built person canonically as an object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = Person.make({ name: "Ed", email: "ed@x.dev" })
      const encoded = yield* Person.FromValue.encodeUnknownEffect(person)
      assert.deepStrictEqual(encoded, {
        name: "Ed",
        email: "ed@x.dev"
      })
    })
  )

  it.effect(
    "a rebuilt person loses its provenance and encodes as an object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect("Ann <ann@x.dev>")
      const edited = Person.make(Struct.assign(person, { email: "new@x.dev" }))
      assertNone(Person.wireStringOf(edited))
      const encoded = yield* Person.FromValue.encodeUnknownEffect(edited)
      assert.deepStrictEqual(
        encoded,
        {
          name: "Ann",
          email: "new@x.dev"
        },
        "a shorthand for a rebuilt instance would invent an encoding it was never read in"
      )
    })
  )

  it.effect(
    "an explicitly string-typed field re-serializes a rebuilt person canonically",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromString.decodeEffect("Ann <ann@x.dev>")
      const edited = Person.make(Struct.assign(person, { email: "new@x.dev" }))
      const encoded = yield* Person.FromString.encodeUnknownEffect(edited)
      assert.strictEqual(
        encoded,
        "Ann <new@x.dev>",
        "FromString has no object form, so it rebuilds the shorthand from the fields instead of stale text"
      )
    })
  )

  it.effect(
    "reports the shorthand text via wireStringOf, and None for the object form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const fromString = yield* Person.FromValue.decodeEffect("Ann <ann@x.dev>")
      const fromObject = yield* Person.FromValue.decodeEffect({ name: "Ann", email: "ann@x.dev" })
      assertSome(Person.wireStringOf(fromString), "Ann <ann@x.dev>")
      assertNone(Person.wireStringOf(fromObject))
    })
  )

  it.effect(
    "still rejects a malformed person object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* Person.FromValue.decodeUnknownEffect({ name: 123 }).pipe(
        Effect.flip,
        Effect.asVoid,
        Effect.exit
      )
      assertExitSuccess(result, undefined)
    })
  )

  it.effect(
    "an email-only shorthand yields an empty name, not a failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect("<dee@example.com>")
      assert.strictEqual(person.email, "dee@example.com")
      assert.strictEqual(person.name, "")
    })
  )
})

describe("Person — stale wire provenance (unfrozen Schema.Class instances keep their WeakMap entry when edited)", () => {
  it.effect(
    "a MUTATED string-decoded person does not re-emit the stale shorthand",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect("Ann <ann@x.dev>")
      Object.assign(person, { email: "new@x.dev" } satisfies Partial<Person>)
      const encoded = yield* Person.FromValue.encodeUnknownEffect(person)
      assert.notStrictEqual(encoded, "Ann <ann@x.dev>", "the stale shorthand must not be replayed")
      assert.strictEqual(
        encoded,
        "Ann <new@x.dev>",
        "the edit reaches the manifest and an edited shorthand stays shorthand, not the object form"
      )
    })
  )

  it.effect(
    "a MUTATED name is reflected too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect("Ann <ann@x.dev>")
      Object.assign(person, { name: "Bea" } satisfies Partial<Person>)
      const encoded = yield* Person.FromValue.encodeUnknownEffect(person)
      assert.notStrictEqual(encoded, "Ann <ann@x.dev>")
      assert.strictEqual(encoded, "Bea <ann@x.dev>")
    })
  )

  it.effect(
    "a MUTATED url is reflected too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect("Ann (https://old.dev)")
      Object.assign(person, { url: "https://new.dev" } satisfies Partial<Person>)
      const encoded = yield* Person.FromValue.encodeUnknownEffect(person)
      assert.notStrictEqual(encoded, "Ann (https://old.dev)")
      assert.strictEqual(encoded, "Ann (https://new.dev)")
    })
  )

  it.effect(
    "the same guard holds on the FromString codec",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromString.decodeEffect("Ann <ann@x.dev>")
      Object.assign(person, { email: "new@x.dev" } satisfies Partial<Person>)
      const encoded = yield* Person.FromString.encodeUnknownEffect(person)
      assert.strictEqual(encoded, "Ann <new@x.dev>")
    })
  )

  it.effect(
    "a MUTATED object-decoded person does not re-emit the stale object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect({ name: "Ann", email: "ann@x.dev" })
      Object.assign(person, { email: "new@x.dev" } satisfies Partial<Person>)
      const encoded = yield* Person.FromValue.encodeUnknownEffect(person)
      assert.deepStrictEqual<unknown>(encoded, {
        name: "Ann",
        email: "new@x.dev"
      })
    })
  )

  it.effect(
    "a mutated REST entry does not re-emit the stale object (the half a field-by-field check misses)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect({ name: "Ann", twitter: "@ann" })
      Object.assign(person, { rest: { twitter: "@bea" } } satisfies Partial<Person>)
      const encoded = yield* Person.FromValue.encodeUnknownEffect(person)
      assert.deepStrictEqual<unknown>(encoded, {
        twitter: "@bea",
        name: "Ann"
      })
    })
  )

  it.effect(
    "a string-decoded person that GAINS rest keeps it — the shorthand cannot express it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect("Ann")
      Object.assign(person, { rest: { twitter: "@ann" } } satisfies Partial<Person>)
      const encoded = yield* Person.FromValue.encodeUnknownEffect(person)
      assert.notStrictEqual(
        encoded,
        "Ann",
        "isFaithful's string branch must check rest beyond name/email/url: the shorthand cannot carry rest"
      )
      assert.deepStrictEqual<unknown>(
        encoded,
        { twitter: "@ann", name: "Ann" },
        "the one case the object form is right: preserving data outranks preserving shape"
      )
    })
  )

  it.effect(
    "an empty rest does NOT defeat the shorthand replay",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeEffect("Ann <ann@x.dev>")
      Object.assign(person, { rest: {} } satisfies Partial<Person>)
      const encoded = yield* Person.FromValue.encodeUnknownEffect(person)
      assert.strictEqual(
        encoded,
        "Ann <ann@x.dev>",
        "rest: {} carries no information and must not force the person out of its shorthand"
      )
    })
  )

  it.effect(
    "an UNMUTATED person still round-trips its wire form verbatim",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const shorthand = yield* Person.FromValue.decodeEffect("Ann <ann@x.dev> (https://x.dev)")
      const encodedShorthand = yield* Person.FromValue.encodeUnknownEffect(shorthand)
      assert.strictEqual(
        encodedShorthand,
        "Ann <ann@x.dev> (https://x.dev)",
        "the guard must not be so eager that it destroys the provenance replay the WeakMap exists for"
      )
      const object = yield* Person.FromValue.decodeEffect({ twitter: "@ann", name: "Ann" })
      const encodedObject = yield* Person.FromValue.encodeUnknownEffect(object)
      assert.deepStrictEqual<unknown>(encodedObject, {
        twitter: "@ann",
        name: "Ann"
      })
    })
  )
})

describe("Person shorthand property", () => {
  it.effect.prop(
    "a generated plain name round-trips through the shorthand codec unchanged",
    [S.String.check(S.isPattern(/^[A-Za-z][A-Za-z .-]{0,12}[A-Za-z]$/))],
    Effect.fnUntraced(function* ([name]): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromString.decodeEffect(name)
      assert.strictEqual(person.name, name)
      const encoded = yield* Person.FromString.encodeEffect(person)
      assert.strictEqual(encoded, name)
    }),
    { arbitrary: fcRuns(50) }
  )
})
