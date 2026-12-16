import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { Manifest, ManifestDecodeError, UnresolvedDependencyError } from "@beep/npm-spec/Manifest"

import { defaultRuns, roundTrips, roundTripsWith } from "./support/fcRuns.ts"

class ManifestWire extends S.Opaque<ManifestWire, { readonly brand: unique symbol }>()(
  S.Struct({
    dependencies: S.optionalKey(S.Record(S.String, S.String)),
    devDependencies: S.optionalKey(S.Record(S.String, S.String)),
    peerDependencies: S.optionalKey(S.Record(S.String, S.String)),
    optionalDependencies: S.optionalKey(S.Record(S.String, S.String)),
    name: S.optionalKey(S.Json),
    metadata: S.optionalKey(S.Json)
  })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(ManifestWire)
}

const DecodedWireValuesBecauseTheCodecCanonicalizesHandBuiltModels = S.declare(Manifest.is, {
  toCodecArbitrary: () =>
    S.link<Manifest>()(
      ManifestWire,
      SchemaTransformation.transformEffect({
        decode: (value: ManifestWire) =>
          Manifest.schema.decodeUnknownEffect(value).pipe(Effect.mapError((error) => error.issue)),
        encode: (value) =>
          Manifest.schema.encodeEffect(value).pipe(
            Effect.flatMap(ManifestWire.decodeUnknownEffect),
            Effect.mapError((error) => error.issue)
          )
      })
    )
})

describe("Manifest property floor", () => {
  roundTrips("ManifestDecodeError", ManifestDecodeError)
  roundTrips("UnresolvedDependencyError", UnresolvedDependencyError)
  roundTrips("Manifest", Manifest)
  roundTripsWith({
    name: "Manifest.schema",
    schema: Manifest.schema,
    generation: DecodedWireValuesBecauseTheCodecCanonicalizesHandBuiltModels
  })
})

it.effect.prop(
  "manifest wire parsing preserves dependency maps and unknown JSON fields verbatim",
  [Arbitrary.schema(ManifestWire)],
  Effect.fnUntraced(function* ([wire]): Effect.fn.Return<void, ManifestDecodeError> {
    const parsed = yield* Manifest.decode(wire)
    const formatted = parsed.toRecord()
    assert.deepStrictEqual<unknown>(formatted, wire)
    const reparsed = yield* Manifest.decode(formatted)
    assertTrue(Manifest.equivalence(reparsed, parsed))
    assert.deepStrictEqual(reparsed.toRecord(), formatted)
  }),
  defaultRuns
)

it.effect.prop(
  "the manifest wire codec retains an own __proto__ field and arbitrary unknown JSON values",
  [Arbitrary.schema(S.Json), Arbitrary.schema(S.Json), Arbitrary.schema(S.Record(S.String, S.String))],
  Effect.fnUntraced(function* ([prototypeValue, metadata, dependencies]): Effect.fn.Return<void, ManifestDecodeError> {
    const wire = R.fromEntries([
      ["__proto__", prototypeValue],
      ["metadata", metadata],
      ["dependencies", dependencies]
    ])
    const parsed = yield* Manifest.decode(wire)
    const formatted = parsed.toRecord()
    assert.deepStrictEqual<unknown>(formatted, wire)
    assert.deepStrictEqual(R.get(formatted, "__proto__"), O.some(prototypeValue))
    const reparsed = yield* Manifest.decode(formatted)
    assertTrue(Manifest.equivalence(reparsed, parsed))
    assert.deepStrictEqual(reparsed.toRecord(), formatted)
  }),
  defaultRuns
)
