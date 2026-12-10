import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertExitSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { Funding } from "@beep/package-json/Funding"
import type { PackageDecodeError } from "@beep/package-json/Package"
import { Package } from "@beep/package-json/Package"
import { UnknownValue } from "@beep/schema/Wire"

import { fcRuns } from "./support/fcRuns.ts"
import { JsonRecord, fixtureText } from "./support/fixtureText.ts"

const field = Funding.FromField

const assertOwnProtoRest = (entry: Funding): void => {
  const rest = entry.rest
  assertDefined(rest)
  assert.isTrue(R.has(rest, "__proto__"))
  assert.deepStrictEqual(R.get(rest, "__proto__"), O.some({ keep: 1 }))
  assert.strictEqual(Object.getPrototypeOf(rest), Object.prototype)
  assert.deepStrictEqual(R.keys(rest), ["__proto__", "platform"])
}

const assertEncodedProtoEdit = (params: {
  readonly encoded: unknown
  readonly input: Readonly<Record<string, unknown>>
}): void => {
  assertTrue(P.isObject(params.encoded))
  assert.isTrue(R.has(params.encoded, "__proto__"))
  assert.deepStrictEqual(R.get(params.encoded, "__proto__"), O.some({ keep: 1 }))
  assert.strictEqual(Object.getPrototypeOf(params.encoded), Object.prototype)
  assert.deepStrictEqual(params.encoded, { ...params.input, url: "https://new.example" })
}

describe("Funding — own __proto__ extension fidelity", () => {
  it.effect(
    "FromValue and bare/array FromField preserve an own data key after a URL edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const text = '{"url":"https://old.example","__proto__":{"keep":1},"platform":"ko-fi"}'
      const input = yield* JsonRecord.FromJson.decodeEffect(text)
      assert.isTrue(R.has(input, "__proto__"))
      const value = yield* Funding.FromValue.decodeUnknownEffect(input)
      const bare = yield* field.decodeUnknownEffect(input)
      const array = yield* field.decodeUnknownEffect([input, "https://second.example"])
      const bareEntry = bare[0]
      const arrayEntry = array[0]
      assertDefined(bareEntry)
      assertDefined(arrayEntry)
      for (const entry of [value, bareEntry, arrayEntry]) {
        assertOwnProtoRest(entry)
      }
      const encodedInitialValue = yield* Funding.FromValue.encodeUnknownEffect(value)
      const encodedInitialValueJson = yield* UnknownValue.FromJson.encodeEffect(encodedInitialValue)
      assert.strictEqual(encodedInitialValueJson, text)
      const encodedInitialBare = yield* field.encodeUnknownEffect(bare)
      const encodedInitialBareJson = yield* UnknownValue.FromJson.encodeEffect(encodedInitialBare)
      assert.strictEqual(encodedInitialBareJson, text)
      const encodedInitialArray = yield* field.encodeUnknownEffect(array)
      const encodedInitialArrayJson = yield* UnknownValue.FromJson.encodeEffect(encodedInitialArray)
      assert.strictEqual(encodedInitialArrayJson, `[${text},"https://second.example"]`)
      for (const entry of [value, bareEntry, arrayEntry]) {
        Object.assign(entry, { url: "https://new.example" } satisfies Partial<Funding>)
      }
      const encodedValue = yield* Funding.FromValue.encodeUnknownEffect(value)
      const encodedBare = yield* field.encodeUnknownEffect(bare)
      const encodedArray = yield* field.encodeUnknownEffect(array)
      assertTrue(A.isArray(encodedArray))
      for (const encoded of [encodedValue, encodedBare, encodedArray[0]]) {
        assertEncodedProtoEdit({ encoded, input })
      }
      assert.strictEqual(encodedArray[1], "https://second.example")
    })
  )
})

const SECOND_ENTRY = "https://second.example"

const deletionPersists = Effect.fnUntraced(function* (params: {
  readonly array: boolean
  readonly clear: boolean
}): Effect.fn.Return<void, S.SchemaError> {
  const wrap = (entry: unknown): unknown => (params.array ? [entry, SECOND_ENTRY] : entry)
  const text = '{"remove":2,"url":"https://fund.example","keep":1}'
  const input = yield* JsonRecord.FromJson.decodeEffect(text)
  const entries = yield* field.decodeUnknownEffect(wrap(input))
  const encodedInitial = yield* field.encodeUnknownEffect(entries)
  const encodedInitialJson = yield* UnknownValue.FromJson.encodeEffect(encodedInitial)
  assert.strictEqual(encodedInitialJson, params.array ? `[${text},"${SECOND_ENTRY}"]` : text)
  const entry = entries[0]
  assertDefined(entry)
  const rest = entry.rest
  assertDefined(rest)
  if (params.clear) Object.assign(entry, { rest: {} } satisfies Partial<Funding>)
  else Reflect.deleteProperty(rest, "remove")
  const expected = wrap({ url: "https://fund.example", ...(params.clear ? {} : { keep: 1 }) })
  const encoded = yield* field.encodeUnknownEffect(entries)
  assert.deepStrictEqual<unknown>(encoded, expected)
  const encodedJson = yield* UnknownValue.FromJson.encodeEffect(encoded)
  const expectedJson = yield* UnknownValue.FromJson.encodeEffect(expected)
  assert.strictEqual(encodedJson, expectedJson)
})

describe("Funding — extension deletions invalidate remembered-wire replay", () => {
  const cases = A.flatMap([false, true], (array) => A.map([false, true], (clear) => ({ array, clear })))
  for (const params of cases) {
    it.effect(
      `${params.array ? "array" : "bare object"}: ${params.clear ? "clearing rest" : "deleting one key"} persists`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        yield* deletionPersists(params)
      })
    )
  }

  it.effect(
    "an inherited name and an undefined extension still count as additions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const additions: ReadonlyArray<Readonly<Record<string, unknown>>> = [
        { toString: Object.prototype.toString },
        { absent: undefined }
      ]
      for (const rest of additions) {
        const entries = yield* field.decodeUnknownEffect({ url: "https://fund.example", keep: 1 })
        const entry = entries[0]
        assertDefined(entry)
        Object.assign(entry, { rest } satisfies Partial<Funding>)
        const encoded = yield* field.encodeUnknownEffect(entries)
        assertTrue(P.isObject(encoded))
        assert.deepStrictEqual(encoded, { url: "https://fund.example", ...rest })
        assert.deepStrictEqual(R.keys(encoded), ["url", ...R.keys(rest)])
      }
    })
  )
})

describe("Funding.FromField — every encoding decodes to an array", () => {
  it.effect(
    "a bare URL string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect("https://example.com/sponsor")
      assert.lengthOf(entries, 1)
      assert.strictEqual(entries[0]?.url, "https://example.com/sponsor")
      assert.isUndefined(entries[0]?.type)
    })
  )

  it.effect(
    "a single object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect({ type: "individual", url: "https://example.com/sponsor" })
      assert.lengthOf(entries, 1)
      assert.strictEqual(entries[0]?.type, "individual")
      assert.strictEqual(entries[0]?.url, "https://example.com/sponsor")
    })
  )

  it.effect(
    "an array of strings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect(["https://a.example", "https://b.example"])
      assert.deepStrictEqual(
        A.map(entries, (entry) => entry.url),
        ["https://a.example", "https://b.example"]
      )
    })
  )

  it.effect(
    "an array of objects",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect([
        { type: "github", url: "https://github.com/sponsors/dee" },
        { type: "patreon", url: "https://patreon.com/dee" }
      ])
      assert.deepStrictEqual(
        A.map(entries, (entry) => entry.type),
        ["github", "patreon"]
      )
    })
  )

  it.effect(
    "a mixed array",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect([
        "https://a.example",
        { type: "github", url: "https://b.example" }
      ])
      assert.lengthOf(entries, 2)
      assert.isUndefined(entries[0]?.type)
      assert.strictEqual(entries[1]?.type, "github")
    })
  )
})

describe("Funding.FromField — wire fidelity (reading normalizes to an array, writing does not)", () => {
  const roundTrip = (wire: unknown) => Effect.flatMap(field.decodeUnknownEffect(wire), field.encodeUnknownEffect)

  it.effect(
    "a lone bare string stays bare",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const result = yield* roundTrip("https://example.com/sponsor")
      assert.deepStrictEqual<unknown>(
        result,
        "https://example.com/sponsor",
        "encode must not wrap a lone bare string in an array"
      )
    })
  )

  it.effect(
    "a lone bare object stays bare, verbatim",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = { type: "individual", url: "https://example.com/sponsor" }
      const result = yield* roundTrip(wire)
      assert.deepStrictEqual<unknown>(result, wire)
    })
  )

  it.effect(
    "a one-element array stays an array",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const result = yield* roundTrip(["https://example.com/sponsor"])
      assert.deepStrictEqual<unknown>(
        result,
        ["https://example.com/sponsor"],
        "an authored array form must not collapse to a bare value"
      )
    })
  )

  it.effect(
    "a mixed array keeps each entry's own encoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = ["https://a.example", { type: "github", url: "https://b.example" }]
      const result = yield* roundTrip(wire)
      assert.deepStrictEqual<unknown>(result, wire)
    })
  )

  it.effect(
    "key order inside an object entry survives",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = [{ url: "https://a.example", type: "github" }]
      const result = yield* roundTrip(wire)
      const resultJson = yield* UnknownValue.FromJson.encodeEffect(result)
      const wireJson = yield* UnknownValue.FromJson.encodeEffect(wire)
      assert.deepStrictEqual<unknown>(
        resultJson,
        wireJson,
        "url before type is legal and a formatter must not reorder it"
      )
    })
  )

  it.effect(
    "a hand-built array has no provenance and encodes as an array",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const built = [Funding.make({ url: "https://example.com/sponsor" })]
      const encoded = yield* field.encodeUnknownEffect(built)
      assert.deepStrictEqual<unknown>(
        encoded,
        [{ url: "https://example.com/sponsor" }],
        "provenance must not survive being copied into a hand-built value"
      )
    })
  )

  it.effect(
    "adding a second entry to a decoded bare field upgrades it to an array",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect("https://a.example")
      const expanded = A.append(entries, Funding.make({ url: "https://b.example" }))
      const encoded = yield* field.encodeUnknownEffect(expanded)
      assert.deepStrictEqual<unknown>(
        encoded,
        ["https://a.example", { url: "https://b.example" }],
        "bare replay is guarded on the remembered entry still being alone"
      )
    })
  )

  it.effect(
    "an entry edited in place is not replayed stale",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect("https://old.example")
      const entry = entries[0]
      assertDefined(entry)
      Object.assign(entry, { url: "https://new.example" } satisfies Partial<Funding>)
      const encoded = yield* field.encodeUnknownEffect(entries)
      assert.deepStrictEqual<unknown>(
        encoded,
        "https://new.example",
        "Schema.Class instances are not frozen; an unguarded replay writes the original wire and drops the edit"
      )
    })
  )

  it.effect(
    "an entry that gains a `type` can no longer be a bare string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect("https://example.com/sponsor")
      const entry = entries[0]
      assertDefined(entry)
      Object.assign(entry, { type: "github" } satisfies Partial<Funding>)
      const encoded = yield* field.encodeUnknownEffect(entries)
      assert.deepStrictEqual<unknown>(
        encoded,
        {
          type: "github",
          url: "https://example.com/sponsor"
        },
        "a string has no syntax for type: data fidelity outranks shape fidelity where they conflict"
      )
    })
  )
})

describe("Funding — unknown keys", () => {
  it.effect(
    "collect into `rest` and survive a round trip",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect([{ url: "https://a.example", platform: "ko-fi" }])
      assert.deepStrictEqual(entries[0]?.rest, { platform: "ko-fi" })
      const encoded = yield* field.encodeUnknownEffect(entries)
      assert.deepStrictEqual<unknown>(encoded, [{ url: "https://a.example", platform: "ko-fi" }])
    })
  )

  it.effect(
    "an unknown key added after the decode is not dropped",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect([{ url: "https://a.example" }])
      const entry = entries[0]
      assertDefined(entry)
      Object.assign(entry, { rest: { platform: "ko-fi" } } satisfies Partial<Funding>)
      const encoded = yield* field.encodeUnknownEffect(entries)
      assert.deepStrictEqual<unknown>(encoded, [{ url: "https://a.example", platform: "ko-fi" }])
    })
  )

  it.effect(
    "there is never a literal `rest` key on the wire",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* field.encodeUnknownEffect([Funding.make({ url: "https://a.example", rest: { x: 1 } })])
      assert.deepStrictEqual<unknown>(encoded, [{ url: "https://a.example", x: 1 }])
    })
  )
})

describe("Funding — `url` is required (unlike an email-only Bugs entry, a url-less entry says nothing)", () => {
  it.effect(
    "an object without a url fails to decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* field
        .decodeUnknownEffect([{ type: "github" }])
        .pipe(Effect.flip, Effect.asVoid, Effect.exit)
      assertExitSuccess(result, undefined)
    })
  )

  it.effect(
    "a non-string url fails to decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* field.decodeUnknownEffect({ url: 42 }).pipe(Effect.flip, Effect.asVoid, Effect.exit)
      assertExitSuccess(result, undefined)
    })
  )
})

describe("funding — Package integration", () => {
  const fixture: unknown = Result.getOrThrow(
    UnknownValue.FromJson.decodeUnknownResult(fixtureText("package-json.input.json"))
  )
  assertTrue(P.isObject(fixture))

  it.effect(
    "Package decodes and round-trips a real manifest's funding field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | PackageDecodeError> {
      const fixtureWithFunding = { ...fixture, private: false, funding: "https://github.com/sponsors/spencerbeggs" }
      const pkg = yield* Package.decode(fixtureWithFunding)
      assert.strictEqual(pkg.funding?.[0]?.url, "https://github.com/sponsors/spencerbeggs")
      const encoded = yield* Package.schema.encodeUnknownEffect(pkg)
      assert.deepStrictEqual<unknown>(encoded.funding, "https://github.com/sponsors/spencerbeggs")
      assert.isUndefined(pkg.rest?.funding, "funding is a modeled field, not an unknown key parked in rest")
    })
  )

  it.effect(
    "funding lands in npm's canonical key position",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | PackageDecodeError> {
      const pkg = yield* Package.decode({
        name: "pkg",
        version: "1.0.0",
        funding: "https://a.example",
        license: "MIT",
        repository: "dee/pkg"
      })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(pkg.toJsonString())
      const keys = R.keys(parsed)
      const fundingIndex = O.getOrThrow(A.findFirstIndex(keys, (key) => key === "funding"))
      const repositoryIndex = O.getOrThrow(A.findFirstIndex(keys, (key) => key === "repository"))
      const licenseIndex = O.getOrThrow(A.findFirstIndex(keys, (key) => key === "license"))
      assert.isTrue(fundingIndex > repositoryIndex)
      assert.isTrue(fundingIndex < licenseIndex)
    })
  )

  it.effect(
    "absence stays absence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | PackageDecodeError> {
      const pkg = yield* Package.decode({ name: "pkg", version: "1.0.0" })
      assert.isUndefined(pkg.funding)
      assert.isFalse("funding" in (yield* Package.schema.encodeUnknownEffect(pkg)))
    })
  )
})

describe("Funding — string shorthand property", () => {
  it.effect.prop(
    "a generated bare-string field decodes to one entry and re-encodes as the same string",
    [S.String],
    Effect.fnUntraced(function* ([url]): Effect.fn.Return<void, S.SchemaError> {
      const entries = yield* field.decodeUnknownEffect(url)
      assert.strictEqual(entries[0]?.url, url)
      const encoded = yield* field.encodeUnknownEffect(entries)
      assert.strictEqual(encoded, url)
    }),
    { arbitrary: fcRuns(50) }
  )
})
