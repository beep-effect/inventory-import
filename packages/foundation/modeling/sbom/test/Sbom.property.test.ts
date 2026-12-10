import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Sbom, SbomInput, SbomJsonOptions, SbomWriteError } from "@beep/sbom/Sbom"
import { SbomDocument, documentJson } from "@beep/sbom/SbomDocument"
import { withStatics } from "@beep/schema/SchemaUtils"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

const PrettyJson = S.fromJsonString(S.Json, { space: 2 }).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

describe("Sbom property floor", () => {
  roundTrips("SbomInput", SbomInput)
  roundTrips("SbomJsonOptions", SbomJsonOptions)
  roundTrips("SbomWriteError", SbomWriteError)
})

it.effect.prop(
  "SBOM JSON is faithful to the CycloneDX projection and formatting is idempotent",
  [Arbitrary.schema(SbomDocument)],
  Effect.fnUntraced(function* ([document]): Effect.fn.Return<void, S.SchemaError> {
    const bytes = Sbom.toJson(document)
    const parsed = yield* PrettyJson.decodeEffect(bytes)
    const projection = yield* S.decodeUnknownEffect(S.Json)(documentJson(document))
    assertTrue(S.toEquivalence(S.Json)(parsed, projection))
    const formatted = yield* PrettyJson.encodeEffect(parsed)
    assert.strictEqual(formatted, bytes)
    const reparsed = yield* PrettyJson.decodeEffect(formatted)
    assert.deepStrictEqual(reparsed, parsed)
    const value2 = yield* PrettyJson.encodeEffect(reparsed)
    assert.strictEqual(value2, formatted)
  }),
  defaultRuns
)

it.effect.prop(
  "the stable-byte guarantee holds across repeated generation",
  [Arbitrary.schema(SbomInput)],
  Effect.fnUntraced(function* ([input]): Effect.fn.Return<void> {
    const document = Sbom.generate(input)
    assert.strictEqual(Sbom.toJson(Sbom.generate(input)), Sbom.toJson(document))
    assert.deepStrictEqual(document.metadata?.component, input.root)
    assert.notStrictEqual(
      document.metadata?.component,
      input.root,
      "single admission copies: the root is the caller value by structure, never by reference"
    )
  }),
  defaultRuns
)
