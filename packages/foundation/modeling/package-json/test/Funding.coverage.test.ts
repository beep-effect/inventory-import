import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Funding } from "@beep/package-json/Funding"

import { fcRuns } from "./support/fcRuns.ts"

class ObjectWire extends S.Opaque<ObjectWire, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String,
    type: S.optionalKey(S.String)
  })
) {}

it.effect(
  "FromValue preserves spelling and rebuilds remembered objects when url or type changes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const original = yield* Funding.FromValue.decodeEffect({ url: "old", type: "github", custom: 42 })
    const encodedOriginal = yield* Funding.FromValue.encodeEffect(original)
    assert.deepStrictEqual(encodedOriginal, {
      url: "old",
      type: "github",
      custom: 42
    })
    const urlChanged = Funding.make({ url: "new", type: "github", rest: { custom: 42 } })
    Funding.rememberWire(urlChanged, { url: "old", type: "github", custom: 42 })
    const encodedUrlChanged = yield* Funding.FromValue.encodeEffect(urlChanged)
    assert.deepStrictEqual(encodedUrlChanged, {
      url: "new",
      type: "github",
      custom: 42
    })
    const typeChanged = Funding.make({ url: "old", type: "other" })
    Funding.rememberWire(typeChanged, { url: "old", type: "github" })
    const encodedTypeChanged = yield* Funding.FromValue.encodeEffect(typeChanged)
    assert.deepStrictEqual(encodedTypeChanged, { url: "old", type: "other" })
  })
)

it.effect.prop(
  "FromValue replays a generated object entry verbatim",
  [ObjectWire],
  Effect.fnUntraced(function* ([wire]): Effect.fn.Return<void, S.SchemaError> {
    const funding = yield* Funding.FromValue.decodeEffect(wire)
    assert.strictEqual(funding.url, wire.url)
    const encoded = yield* Funding.FromValue.encodeEffect(funding)
    assert.deepStrictEqual(encoded, wire)
  }),
  { arbitrary: fcRuns(50) }
)
