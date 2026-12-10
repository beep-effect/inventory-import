import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"

import { Funding } from "@beep/package-json/Funding"

import { defaultRuns, roundTrips, roundTripsWith } from "./support/fcRuns.ts"

class FieldsSample extends S.Opaque<FieldsSample, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String,
    type: S.optionalKey(S.String),
    rest: S.optionalKey(S.Record(S.String.check(S.isPattern(/^x-[a-z]+$/)), S.Unknown))
  })
) {}

const makeThroughFundingClass = (fields: FieldsSample) =>
  Funding.make({
    url: fields.url,
    ...(P.isNotUndefined(fields.type) ? { type: fields.type } : {}),
    ...(P.isNotUndefined(fields.rest) ? { rest: fields.rest } : {})
  })

const FundingSample = S.instanceOf(Funding, {
  toCodecArbitrary: () =>
    S.link<Funding>()(FieldsSample, {
      decode: SchemaGetter.transform(makeThroughFundingClass),
      encode: SchemaGetter.transform((entry) =>
        FieldsSample.make({
          url: entry.url,
          ...(P.isNotUndefined(entry.type) ? { type: entry.type } : {}),
          ...(P.isNotUndefined(entry.rest) ? { rest: entry.rest } : {})
        })
      )
    })
})

const normalizeEntry = (entry: Funding): Funding =>
  Funding.make(Struct.assign(entry, { rest: P.isUndefined(entry.rest) ? {} : entry.rest }))

const equivalentEntry: {
  (left: Funding, right: Funding): boolean
  (right: Funding): (left: Funding) => boolean
} = dual(2, (left: Funding, right: Funding): boolean =>
  Funding.equivalence(normalizeEntry(left), normalizeEntry(right))
)

const equivalentField: {
  (left: ReadonlyArray<Funding>, right: ReadonlyArray<Funding>): boolean
  (right: ReadonlyArray<Funding>): (left: ReadonlyArray<Funding>) => boolean
} = dual(2, (left: ReadonlyArray<Funding>, right: ReadonlyArray<Funding>): boolean =>
  Funding.Collection.equivalence(A.map(left, normalizeEntry), A.map(right, normalizeEntry))
)

class ObjectWireSample extends S.Opaque<ObjectWireSample, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String,
    type: S.optionalKey(S.String),
    "x-note": S.Json
  })
) {}

class ArrayItemObjectSample extends S.Opaque<ArrayItemObjectSample, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String,
    "x-note": S.Json
  })
) {}

const FundingFieldWire = S.Union([S.String, ObjectWireSample, S.Array(S.Union([S.String, ArrayItemObjectSample]))])

describe("Funding property floor", () => {
  roundTrips("Funding", Funding)
  roundTripsWith({
    name: "Funding.FromValue",
    schema: Funding.FromValue,
    generation: FundingSample,
    equivalent: equivalentEntry
  })
  roundTripsWith({
    name: "Funding.FromField",
    schema: Funding.FromField,
    generation: S.Array(FundingSample),
    equivalent: equivalentField
  })
})

it.effect.prop(
  "wire fidelity retains bare strings, objects and mixed arrays",
  [Arbitrary.schema(FundingFieldWire)],
  Effect.fnUntraced(function* ([wire]): Effect.fn.Return<void, S.SchemaError> {
    const entries = yield* Funding.FromField.decodeUnknownEffect(wire)
    const encoded = yield* Funding.FromField.encodeEffect(entries)
    assert.deepStrictEqual<unknown>(encoded, wire)
  }),
  defaultRuns
)
