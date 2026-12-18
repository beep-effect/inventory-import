/**
 * The JSON the CLI and the forwarding route exchange.
 *
 * @packageDocumentation
 */
import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Founded, FoundingAsked, FoundingMessage, StoredFoundingAsked } from "../../src/api/Founding.contract.ts"

const roundTrip = <A, I>(schema: S.Codec<A, I>) =>
  Effect.fnUntraced(function* (value: A): Effect.fn.Return<void, S.SchemaError> {
    const json = S.fromJsonString(schema)
    const encoded = yield* S.encodeEffect(json)(value)
    expect(yield* S.decodeEffect(json)(encoded)).toEqual(value)
  })

it.effect.prop(
  "round trips new and stored requests, receipts and explanations",
  [
    Arbitrary.schema(FoundingAsked),
    Arbitrary.schema(StoredFoundingAsked),
    Arbitrary.schema(Founded),
    Arbitrary.schema(FoundingMessage)
  ],
  Effect.fnUntraced(function* ([asked, stored, founded, message]): Effect.fn.Return<void, S.SchemaError> {
    yield* roundTrip(FoundingAsked)(asked)
    yield* roundTrip(StoredFoundingAsked)(stored)
    yield* roundTrip(Founded)(founded)
    yield* roundTrip(FoundingMessage)(message)
  })
)
