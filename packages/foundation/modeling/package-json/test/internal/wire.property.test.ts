import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { withStatics } from "@beep/schema/SchemaUtils"

import { makeWire } from "../../src/internal/wire.ts"
import { defaultRuns } from "../support/fcRuns.ts"

const ExtrasDisjointFromTypedFields = S.Record(
  S.String.check(S.isPattern(/^(?:x-[a-z]+|__proto__|constructor|rest)$/)),
  S.Json
)

class Manifest extends S.Class<Manifest, { readonly brand: unique symbol }>("WirePropertyManifest")({
  name: S.String,
  size: S.BigIntFromString,
  rest: ExtrasDisjointFromTypedFields
}) {
  static readonly equivalence = S.toEquivalence(Manifest)
}

class ExtendedManifest extends Manifest.extend<ExtendedManifest>("WirePropertyExtendedManifest")({
  enabled: S.Boolean
}) {
  static readonly equivalence = S.toEquivalence(ExtendedManifest)
}

class CollidingManifest extends S.Class<CollidingManifest, { readonly brand: unique symbol }>("WireCollisionManifest")({
  name: S.String,
  size: S.BigIntFromString,
  enabled: S.Boolean,
  rest: S.Record(S.String, S.Json)
}) {}

const withWireStatics = <A, E>(codec: S.Codec<A, E>) =>
  codec.pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )

const manifestWire = withWireStatics(makeWire(Manifest))
const extendedWire = withWireStatics(makeWire(ExtendedManifest))
const collisionWire = withWireStatics(makeWire(CollidingManifest))

describe("makeWire property floor", () => {
  it.effect.prop(
    "base codec decodes every encoding to an equivalent class value",
    [Arbitrary.schema(manifestWire)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* manifestWire.encodeEffect(value)
      const decoded = yield* manifestWire.decodeEffect(encoded)
      assertTrue(Manifest.equivalence(decoded, value))
      const reencoded = yield* manifestWire.encodeEffect(decoded)
      assert.deepStrictEqual(reencoded, encoded)
    }),
    defaultRuns
  )

  it.effect.prop(
    "extended codec decodes every encoding including subclass fields",
    [Arbitrary.schema(extendedWire)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* extendedWire.encodeEffect(value)
      const decoded = yield* extendedWire.decodeEffect(encoded)
      assertTrue(ExtendedManifest.equivalence(decoded, value))
      const reencoded = yield* extendedWire.encodeEffect(decoded)
      assert.deepStrictEqual(reencoded, encoded)
    }),
    defaultRuns
  )

  it.effect.prop(
    "unknown JSON keys survive decode, a typed-field edit and re-encoding",
    [Arbitrary.schema(extendedWire), Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([value, name]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* extendedWire.encodeEffect(value)
      const decoded = yield* extendedWire.decodeEffect(encoded)
      const edited = ExtendedManifest.make(Struct.assign(decoded, { name }))
      const written = yield* extendedWire.encodeEffect(edited)
      assert.deepStrictEqual(written, { ...encoded, name })
      const reread = yield* extendedWire.decodeEffect(written)
      assert.deepStrictEqual(reread.rest, decoded.rest)
      assert.strictEqual(reread.name, name)
    }),
    defaultRuns
  )

  it.effect.prop(
    "typed base and subclass members win over colliding rest values",
    [Arbitrary.schema(extendedWire), Arbitrary.schema(S.Json)],
    Effect.fnUntraced(function* ([value, collision]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* extendedWire.encodeEffect(value)
      const colliding = CollidingManifest.make({
        name: value.name,
        size: value.size,
        enabled: value.enabled,
        rest: { ...value.rest, name: collision, size: collision, enabled: collision }
      })
      const encodedColliding = yield* collisionWire.encodeEffect(colliding)
      assert.deepStrictEqual(
        encodedColliding,
        encoded,
        "a broad rest schema tests the factory precedence apart from the identity-domain key restriction"
      )
    }),
    defaultRuns
  )

  it.effect.prop(
    "an own __proto__ JSON key survives partitioning and flattening as data",
    [Arbitrary.schema(extendedWire), Arbitrary.schema(S.Json)],
    Effect.fnUntraced(function* ([value, extra]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* extendedWire.encodeEffect(value)
      const raw = { ...encoded, ["__proto__"]: extra }
      const decoded = yield* extendedWire.decodeEffect(raw)
      assert.deepStrictEqual(Reflect.get(decoded.rest, "__proto__"), extra)
      const reencoded = yield* extendedWire.encodeEffect(decoded)
      assert.deepStrictEqual(reencoded, raw)
    }),
    defaultRuns
  )
})
