import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import {
  DependencyMapField,
  PeerDependenciesMetaField,
  PublishConfigField,
  StringMapField
} from "@beep/package-json/Package"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

class Fields extends S.Opaque<Fields, { readonly brand: unique symbol }>()(
  S.Struct({
    dependencies: DependencyMapField,
    engines: S.optionalKey(StringMapField)
  })
) {
  static readonly decodeEffect = S.decodeEffect(Fields)
  static readonly encodeEffect = S.encodeEffect(Fields)
}

describe("Package field schemas", () => {
  it("carry their owning schema identity metadata", () => {
    for (const [identifier, schema] of [
      [$I.id("DependencyMapField"), DependencyMapField],
      [$I.id("StringMapField"), StringMapField],
      [$I.id("PublishConfigField"), PublishConfigField],
      [$I.id("PeerDependenciesMetaField"), PeerDependenciesMetaField]
    ] as const) {
      assert.include(S.resolveAnnotations(schema), { identifier })
    }
  })

  it.effect(
    "preserve map round trips, validation and the absent dependency default",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | HashMap.HashMap<string, string>> {
      for (const schema of [DependencyMapField, StringMapField] as const) {
        const input = { lodash: "^4.0.0", "@scope/pkg": "workspace:*" }
        const decoded = yield* schema.decodeEffect(input)
        assert.isTrue(HashMap.isHashMap(decoded))
        const encoded = yield* schema.encodeEffect(decoded)
        assert.deepStrictEqual(encoded, input)
        const error = yield* Effect.flip(schema.decodeUnknownEffect({ lodash: 42 }))
        assert.instanceOf(error, S.SchemaError)
      }
      const decoded = yield* Fields.decodeEffect({})
      assert.isTrue(HashMap.isEmpty(decoded.dependencies))
      assert.isUndefined(decoded.engines)
      const encoded = yield* Fields.encodeEffect(decoded)
      assert.deepStrictEqual(encoded, { dependencies: {} })
    })
  )

  it.effect(
    "preserve open publish config and optional peer metadata",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | PeerDependenciesMetaField> {
      const config = { access: "public", targets: ["node"], custom: { enabled: true } }
      const decodedConfig = yield* PublishConfigField.decodeEffect(config)
      const encodedConfig = yield* PublishConfigField.encodeEffect(decodedConfig)
      assert.deepStrictEqual(encodedConfig, config)
      const peers = { lodash: { optional: true }, react: {} }
      const decodedPeers = yield* PeerDependenciesMetaField.decodeEffect(peers)
      const encodedPeers = yield* PeerDependenciesMetaField.encodeEffect(decodedPeers)
      assert.deepStrictEqual(encodedPeers, peers)
      const error = yield* Effect.flip(PeerDependenciesMetaField.decodeUnknownEffect({ react: { optional: "yes" } }))
      assert.instanceOf(error, S.SchemaError)
    })
  )
})

describe("Package field schemas property", () => {
  it.effect.prop(
    "a generated string map decodes to a HashMap of the same size and encodes back",
    [S.Record(S.String, S.String)],
    Effect.fnUntraced(function* ([input]): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* StringMapField.decodeEffect(input)
      assert.strictEqual(HashMap.size(decoded), R.size(input))
      const encoded = yield* StringMapField.encodeEffect(decoded)
      assert.deepStrictEqual(encoded, input)
    }),
    { arbitrary: fcRuns(50) }
  )
})
