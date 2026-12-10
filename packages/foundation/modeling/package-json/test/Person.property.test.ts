import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { ManifestEmail, Person } from "@beep/package-json/Person"

import { defaultRuns, generationOnlyDefect, roundTrips } from "./support/fcRuns.ts"

class ObjectWire extends S.Opaque<ObjectWire, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    email: S.optionalKey(ManifestEmail),
    url: S.optionalKey(S.String),
    extra: S.Json
  })
) {}

const ValueWire = S.Union([S.String, ObjectWire])
type ValueWire = typeof ValueWire.Type

const stringCodec = Person.FromString.annotate({
  toCodecArbitrary: () =>
    S.link<Person>()(
      S.String,
      SchemaTransformation.transformEffect<Person, string>({
        decode: (wire) => Person.FromString.decodeEffect(wire).pipe(Effect.orDie),
        encode: generationOnlyDefect
      })
    )
})

const objectCodec = Person.schema.annotate({
  toCodecArbitrary: () =>
    S.link<Person>()(
      ObjectWire,
      SchemaTransformation.transformEffect<Person, ObjectWire>({
        decode: (wire) => Person.schema.decodeUnknownEffect(wire).pipe(Effect.orDie),
        encode: generationOnlyDefect
      })
    )
})

const valueCodec = Person.FromValue.annotate({
  toCodecArbitrary: () =>
    S.link<Person>()(
      ValueWire,
      SchemaTransformation.transformEffect<Person, ValueWire>({
        decode: (wire) => Person.FromValue.decodeUnknownEffect(wire).pipe(Effect.orDie),
        encode: generationOnlyDefect
      })
    )
})

describe("person property floor", () => {
  roundTrips("Person class", Person)
  roundTrips("Person.schema", objectCodec)
  roundTrips("Person.FromString", stringCodec)
  roundTrips("Person.FromValue", valueCodec)

  it.effect.prop(
    "person wire spelling and unknown fields survive exactly",
    [Arbitrary.schema(ValueWire)],
    Effect.fnUntraced(function* ([wire]): Effect.fn.Return<void, S.SchemaError> {
      const person = yield* Person.FromValue.decodeUnknownEffect(wire)
      const encoded = yield* Person.FromValue.encodeEffect(person)
      assert.deepStrictEqual<unknown>(encoded, wire)
    }),
    defaultRuns
  )

  it.effect.prop(
    "person shorthand parsing and formatting are idempotent and faithful",
    [Arbitrary.schema(stringCodec)],
    Effect.fnUntraced(function* ([person]): Effect.fn.Return<void, S.SchemaError> {
      const text = yield* Person.FromString.encodeEffect(person)
      const parsed = yield* Person.FromString.decodeEffect(text)
      const reencoded = yield* Person.FromString.encodeEffect(parsed)
      const twice = yield* Person.FromString.decodeEffect(reencoded)
      assert.deepStrictEqual(twice, parsed)
      const finalText = yield* Person.FromString.encodeEffect(twice)
      assert.strictEqual(finalText, text)
    }),
    defaultRuns
  )
})
