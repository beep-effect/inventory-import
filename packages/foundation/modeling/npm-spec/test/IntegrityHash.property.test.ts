import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import {
  CorepackIntegrityHash,
  IntegrityAlgorithm,
  IntegrityHash,
  InvalidIntegrityHashError,
  InvalidSriIntegrityHashError,
  SriIntegrityHash
} from "@beep/npm-spec/IntegrityHash"

import { defaultRuns, roundTrips, roundTripsWith } from "./support/fcRuns.ts"

const GeneratableIntegrity = IntegrityHash.check(
  S.isPattern(
    /^(?:(?:sha1|sha256|sha384|sha512)-[A-Za-z0-9+/]+={0,2}|(?:sha1|sha224|sha256|sha384|sha512)\.[0-9a-f]+|[0-9]+(?:c[0-9]+)?\/[0-9a-f]+)$/
  )
)
const CompleteSha512DigestsTheSriBridgeCanInvert = CorepackIntegrityHash.check(S.isPattern(/^sha512\.[0-9a-f]{128}$/))

describe("IntegrityHash property floor", () => {
  roundTrips("IntegrityAlgorithm", IntegrityAlgorithm)
  roundTrips("InvalidIntegrityHashError", InvalidIntegrityHashError)
  roundTripsWith({ name: "IntegrityHash", schema: IntegrityHash, generation: GeneratableIntegrity })
  roundTrips("SriIntegrityHash", SriIntegrityHash)
  roundTrips("InvalidSriIntegrityHashError", InvalidSriIntegrityHashError)
  roundTrips("CorepackIntegrityHash", CorepackIntegrityHash)
  roundTripsWith({
    name: "CorepackIntegrityHash.FromSri",
    schema: CorepackIntegrityHash.FromSri,
    generation: CompleteSha512DigestsTheSriBridgeCanInvert
  })
})

it.effect.prop(
  "decode preserves every accepted integrity spelling",
  [Arbitrary.schema(GeneratableIntegrity)],
  Effect.fnUntraced(function* ([text]): Effect.fn.Return<void, InvalidIntegrityHashError | S.SchemaError> {
    const decoded = yield* IntegrityHash.decode(text)
    assert.strictEqual(decoded, text)
    const reencoded = yield* IntegrityHash.encodeEffect(decoded)
    assert.strictEqual(reencoded, text)
  }),
  defaultRuns
)

it.effect.prop(
  "SHA-512 conversion preserves digest bytes and canonical SRI formatting is idempotent",
  [Arbitrary.schema(CompleteSha512DigestsTheSriBridgeCanInvert)],
  Effect.fnUntraced(function* ([hash]): Effect.fn.Return<void, InvalidSriIntegrityHashError | S.SchemaError> {
    const sri = yield* CorepackIntegrityHash.FromSri.encodeEffect(hash)
    const fromSri = yield* CorepackIntegrityHash.fromSri(sri)
    assert.strictEqual(fromSri, hash)
    const decoded = yield* CorepackIntegrityHash.FromSri.decodeEffect(sri)
    const canonical = yield* CorepackIntegrityHash.FromSri.encodeEffect(decoded)
    assert.strictEqual(canonical, sri)
    const roundTripped = yield* CorepackIntegrityHash.FromSri.decodeEffect(canonical)
    assert.strictEqual(roundTripped, hash)
    const reencoded = yield* CorepackIntegrityHash.FromSri.encodeEffect(roundTripped)
    assert.strictEqual(reencoded, canonical)
    const quoted = yield* CorepackIntegrityHash.fromSri(`"${sri}"`)
    assert.strictEqual(quoted, hash)
  }),
  defaultRuns
)
