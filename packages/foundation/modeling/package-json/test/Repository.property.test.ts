import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { ManifestEmail } from "@beep/package-json/Person"
import { Bugs, Repository } from "@beep/package-json/Repository"

import { defaultRuns, generationOnlyDefect, roundTrips } from "./support/fcRuns.ts"

class RepositoryObjectWire extends S.Opaque<RepositoryObjectWire, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String,
    type: S.optionalKey(S.String),
    directory: S.optionalKey(S.String),
    extra: S.Json
  })
) {}

class BugsObjectWire extends S.Opaque<BugsObjectWire, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.optionalKey(S.String),
    email: S.optionalKey(ManifestEmail),
    extra: S.Json
  })
) {}

const RepositoryWire = S.Union([S.String, RepositoryObjectWire])
type RepositoryWire = typeof RepositoryWire.Type

const BugsWire = S.Union([S.String, BugsObjectWire])
type BugsWire = typeof BugsWire.Type

const repositoryCodec = Repository.FromValue.annotate({
  toCodecArbitrary: () =>
    S.link<Repository>()(
      RepositoryWire,
      SchemaTransformation.transformEffect<Repository, RepositoryWire>({
        decode: (wire) => Repository.FromValue.decodeUnknownEffect(wire).pipe(Effect.orDie),
        encode: generationOnlyDefect
      })
    )
})

const bugsCodec = Bugs.FromValue.annotate({
  toCodecArbitrary: () =>
    S.link<Bugs>()(
      BugsWire,
      SchemaTransformation.transformEffect<Bugs, BugsWire>({
        decode: (wire) => Bugs.FromValue.decodeUnknownEffect(wire).pipe(Effect.orDie),
        encode: generationOnlyDefect
      })
    )
})

describe("repository property floor", () => {
  roundTrips("Repository class", Repository)
  roundTrips("Bugs class", Bugs)
  roundTrips("Repository.FromValue", repositoryCodec)
  roundTrips("Bugs.FromValue", bugsCodec)

  it.effect.prop(
    "repository original spelling and unknown fields survive exactly",
    [Arbitrary.schema(RepositoryWire)],
    Effect.fnUntraced(function* ([wire]): Effect.fn.Return<void, S.SchemaError> {
      const value = yield* Repository.FromValue.decodeUnknownEffect(wire)
      const encoded = yield* Repository.FromValue.encodeEffect(value)
      assert.deepStrictEqual<unknown>(encoded, wire)
    }),
    defaultRuns
  )

  it.effect.prop(
    "bugs original spelling and unknown fields survive exactly",
    [Arbitrary.schema(BugsWire)],
    Effect.fnUntraced(function* ([wire]): Effect.fn.Return<void, S.SchemaError> {
      const value = yield* Bugs.FromValue.decodeUnknownEffect(wire)
      const encoded = yield* Bugs.FromValue.encodeEffect(value)
      assert.deepStrictEqual<unknown>(encoded, wire)
    }),
    defaultRuns
  )
})
