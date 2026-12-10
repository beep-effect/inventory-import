import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import {
  BinField,
  DependencyMapField,
  ExportsField,
  Package,
  PackageDecodeError,
  PeerDependenciesMetaField,
  PublishConfigField,
  StringMapField
} from "@beep/package-json/Package"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"

import { defaultRuns, roundTrips, roundTripsWith } from "./support/fcRuns.ts"

class FundingObjectSample extends S.Opaque<FundingObjectSample, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String,
    type: S.optionalKey(S.String)
  })
) {}

class WireSample extends S.Opaque<WireSample, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.check(S.isPattern(/^[a-z][a-z0-9-]{0,12}$/)),
    // literal-case: SemVer version literals are fixed version strings
    version: LiteralKit(["1.0.0", "2.3.4", "0.0.1-beta.2"]),
    description: S.optionalKey(S.String),
    private: S.optionalKey(S.Boolean),
    dependencies: S.Record(S.String, S.String),
    devDependencies: S.Record(S.String, S.String),
    peerDependencies: S.Record(S.String, S.String),
    optionalDependencies: S.Record(S.String, S.String),
    scripts: S.Record(S.String, S.String),
    funding: S.optionalKey(S.Union([S.String, FundingObjectSample])),
    "x-custom": S.Json
  })
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(WireSample)
}

const PackageSample = S.instanceOf(Package, {
  toCodecArbitrary: () =>
    S.link<Package>()(WireSample, {
      decode: SchemaGetter.transform((wire) => Result.getOrThrow(Package.schema.decodeUnknownResult(wire))),
      encode: SchemaGetter.transform((pkg) =>
        pkg.pipe(Package.schema.encodeResult, Result.getOrThrow, WireSample.decodeUnknownResult, Result.getOrThrow)
      )
    })
})

const unknownEquivalence = S.toEquivalence(S.Unknown)

it.effect(
  "serialization retains control-character and lone-surrogate dependency keys",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
    const pkg = yield* Package.decode({
      name: "a",
      version: "0.0.1-beta.2",
      peerDependencies: { "\t": "", "\ud890": "" },
      scripts: { j: "Na" },
      "x-custom": [{}, true]
    })
    const text = pkg.toJsonString()
    const raw = yield* UnknownValue.FromJson.decodeEffect(text)
    const parsed = yield* Package.decode(raw)
    assert.strictEqual(parsed.toJsonString(), text, `before: ${text}\nafter: ${parsed.toJsonString()}`)
  })
)

describe("Package property floor", () => {
  roundTrips("DependencyMapField", DependencyMapField)
  roundTrips("StringMapField", StringMapField)
  roundTrips("BinField", BinField)
  roundTrips("ExportsField", ExportsField)
  roundTrips("PublishConfigField", PublishConfigField)
  roundTrips("PeerDependenciesMetaField", PeerDependenciesMetaField)
  roundTrips("PackageDecodeError", PackageDecodeError)
  roundTripsWith({ name: "Package", schema: Package, generation: PackageSample })
  roundTripsWith({ name: "Package.schema", schema: Package.schema, generation: PackageSample })
  roundTripsWith({ name: "Package.wireFor(Package)", schema: Package.wireFor(Package), generation: PackageSample })
})

it.effect.prop(
  "serialization is idempotent and parse/stringify retains package data and unknown fields",
  [Arbitrary.schema(PackageSample)],
  Effect.fnUntraced(function* ([pkg]): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
    const text = pkg.toJsonString()
    const wire = yield* UnknownValue.FromJson.decodeEffect(text)
    const parsed = yield* Package.decode(wire)
    assert.strictEqual(parsed.toJsonString(), text, `before: ${text}\nafter: ${parsed.toJsonString()}`)
    assert.isTrue(Package.equivalence(parsed, pkg))
    const encodedParsed = yield* Package.schema.encodeEffect(parsed)
    const encodedPkg = yield* Package.schema.encodeEffect(pkg)
    assert.isTrue(unknownEquivalence(encodedParsed, encodedPkg))
  }),
  defaultRuns
)
