import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import {
  InTotoStatement,
  InTotoStatementInput,
  InTotoSubject,
  InTotoSubjectInput,
  InvalidSha256DigestError,
  Sha256Digest
} from "@beep/sbom/InTotoStatement"
import { withStatics } from "@beep/schema/SchemaUtils"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

const UppercaseText = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.toUpperCase()),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

describe("InTotoStatement property floor", () => {
  roundTrips("InvalidSha256DigestError", InvalidSha256DigestError)
  roundTrips("Sha256Digest", Sha256Digest)
  roundTrips("InTotoSubject", InTotoSubject)
  roundTrips("InTotoStatementInput", InTotoStatementInput)
  roundTrips("InTotoSubjectInput", InTotoSubjectInput)
  roundTrips("InTotoStatement", InTotoStatement)
})

it.effect.prop(
  "digest parsing is idempotent and faithful for uppercase prefixed input",
  [Arbitrary.schema(Sha256Digest)],
  Effect.fnUntraced(function* ([digest]): Effect.fn.Return<void, InvalidSha256DigestError> {
    const upper = Result.getOrThrow(UppercaseText.decodeResult(digest))
    const parsed = yield* Sha256Digest.parse(`SHA256:${upper}`)
    assert.strictEqual(parsed, digest)
    const parsed2 = yield* Sha256Digest.parse(parsed)
    assert.strictEqual(parsed2, parsed, "a canonical digest string reparses to itself")
    const fromResult3 = yield* Effect.fromResult(Sha256Digest.parseResult(parsed))
    assert.strictEqual(fromResult3, parsed)
  }),
  defaultRuns
)

it.effect.prop(
  "statement JSON formatting is idempotent and parse/stringify preserves its fields",
  [InTotoSubject.pipe(S.Array, Arbitrary.schema), Arbitrary.schema(S.String), Arbitrary.schema(S.Json)],
  Effect.fnUntraced(function* ([subject, predicateType, predicate]): Effect.fn.Return<void, S.SchemaError> {
    const statement = InTotoStatement.of({ subject, predicateType, predicate })
    const bytes = statement.toJson()
    const parsed = yield* InTotoStatement.FromJson.decodeEffect(bytes)
    assertTrue(InTotoStatement.equivalence(parsed, statement))
    assert.strictEqual(parsed.toJson(), bytes)
    const reparsed = yield* InTotoStatement.FromJson.decodeEffect(parsed.toJson())
    assertTrue(InTotoStatement.equivalence(reparsed, parsed))
    assert.strictEqual(reparsed.toJson(), parsed.toJson())
  }),
  defaultRuns
)
