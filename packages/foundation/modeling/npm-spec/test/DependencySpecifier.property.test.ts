import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import type {
  ClassifiedSpecifier,
  InvalidDependencySpecifierError as InvalidErr
} from "@beep/npm-spec/DependencySpecifier"
import {
  CatalogSpecifier,
  DependencyProtocol,
  DependencySpecifier,
  DistTagSpecifier,
  InvalidDependencySpecifierError,
  RangeSpecifier,
  RawSpecifier,
  WorkspaceSpecifier
} from "@beep/npm-spec/DependencySpecifier"

import { defaultRuns, roundTrips, roundTripsWith } from "./support/fcRuns.ts"

const SpecifierText = S.String.check(
  S.isPattern(/^(?:catalog:|workspace:|file:|link:|portal:|npm:|https:\/\/|git\+https:\/\/)[a-zA-Z0-9._@/~^*:-]*$/)
)
const ClassifiedParsedFromWireStringsNotHandBuiltPairs = S.declare(DependencySpecifier.FromString.is, {
  toCodecArbitrary: () =>
    S.link<ClassifiedSpecifier>()(
      SpecifierText,
      SchemaTransformation.transformEffect({
        decode: (value) =>
          DependencySpecifier.FromString.decodeEffect(value).pipe(Effect.mapError((error) => error.issue)),
        encode: (value) =>
          DependencySpecifier.FromString.encodeEffect(value).pipe(Effect.mapError((error) => error.issue))
      })
    )
})
const GeneratableSpecifier = DependencySpecifier.check(
  S.isPattern(/^(?:catalog:|workspace:|file:|link:|portal:|npm:|https:\/\/|git\+https:\/\/)[a-zA-Z0-9._@/~^*:-]*$/)
)

describe("DependencySpecifier property floor", () => {
  roundTrips("InvalidDependencySpecifierError", InvalidDependencySpecifierError)
  roundTrips("DependencyProtocol", DependencyProtocol)
  roundTrips("CatalogSpecifier", CatalogSpecifier)
  roundTrips("WorkspaceSpecifier", WorkspaceSpecifier)
  roundTrips("RangeSpecifier", RangeSpecifier)
  roundTrips("DistTagSpecifier", DistTagSpecifier)
  roundTrips("RawSpecifier", RawSpecifier)
  roundTripsWith({
    name: "DependencySpecifier",
    schema: DependencySpecifier,
    generation: GeneratableSpecifier
  })
  roundTripsWith({
    name: "DependencySpecifier.FromString",
    schema: DependencySpecifier.FromString,
    generation: ClassifiedParsedFromWireStringsNotHandBuiltPairs
  })
})

it.effect.prop(
  "classification preserves the original spelling and parse/stringify/parse is faithful",
  [Arbitrary.schema(SpecifierText)],
  Effect.fnUntraced(function* ([text]): Effect.fn.Return<void, S.SchemaError | InvalidErr> {
    const parsed = yield* DependencySpecifier.FromString.decodeEffect(text)
    assert.strictEqual(parsed.raw, text)
    const decoded = yield* DependencySpecifier.decode(text)
    assert.strictEqual(decoded, text)
    const formatted = yield* DependencySpecifier.FromString.encodeEffect(parsed)
    assert.strictEqual(formatted, text)
    const reparsed = yield* DependencySpecifier.FromString.decodeEffect(formatted)
    assertTrue(DependencySpecifier.FromString.equivalence(reparsed, parsed))
    const reencoded = yield* DependencySpecifier.FromString.encodeEffect(reparsed)
    assert.strictEqual(reencoded, formatted)
  }),
  defaultRuns
)
