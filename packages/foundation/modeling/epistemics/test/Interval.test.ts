import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { knownAt } from "@beep/epistemics/KnowledgeInterval/KnowledgeIntervalBehavior"
import { KnowledgeInterval, KnowledgeIntervalFields } from "@beep/epistemics/KnowledgeInterval/KnowledgeIntervalModel"
import { holdsAt } from "@beep/epistemics/ValidInterval/ValidIntervalBehavior"
import { ValidInterval, ValidIntervalFields } from "@beep/epistemics/ValidInterval/ValidIntervalModel"

import { $T } from "./support/identity.ts"

const at = DateTime.makeUnsafe

const isOrdered = (bounds: { readonly lower: DateTime.Utc; readonly upper: O.Option<DateTime.Utc> }): boolean =>
  O.match(bounds.upper, { onNone: () => true, onSome: (to) => DateTime.isLessThan(bounds.lower, to) })

class ValidRow extends S.Opaque<ValidRow, { readonly brand: unique symbol }>()(
  S.Struct({ ...ValidIntervalFields, name: S.String }).pipe(
    $T.annotate("ValidRow", { description: "A flat row that spreads the valid time interval fields." })
  )
) {
  static readonly decodeEffect = S.decodeEffect(ValidRow)
  static readonly encodeEffect = S.encodeEffect(ValidRow)
}

class KnowledgeRow extends S.Opaque<KnowledgeRow, { readonly brand: unique symbol }>()(
  S.Struct({ ...KnowledgeIntervalFields, name: S.String }).pipe(
    $T.annotate("KnowledgeRow", { description: "A flat row that spreads the knowledge-time interval fields." })
  )
) {
  static readonly decodeEffect = S.decodeEffect(KnowledgeRow)
  static readonly encodeEffect = S.encodeEffect(KnowledgeRow)
}

describe("ValidInterval", () => {
  const decode = S.decodeEffect(ValidInterval)
  const encode = S.encodeEffect(ValidInterval)

  it.effect(
    "round-trips flat epoch-millis columns with a null open end",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const open = yield* decode({ validFrom: 1_000, validTo: null })
      const closed = yield* decode({ validFrom: 1_000, validTo: 2_000 })
      assertNone(open.validTo)
      const openEncoded = yield* encode(open)
      const closedEncoded = yield* encode(closed)
      expect(openEncoded).toStrictEqual({ validFrom: 1_000, validTo: null })
      expect(closedEncoded).toStrictEqual({ validFrom: 1_000, validTo: 2_000 })
    })
  )

  it.effect(
    "holds on [validFrom, validTo)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const closed = yield* decode({ validFrom: 1_000, validTo: 2_000 })
      expect(holdsAt(closed, at(999))).toBe(false)
      expect(holdsAt(closed, at(1_000))).toBe(true)
      expect(holdsAt(closed, at(1_999))).toBe(true)
      expect(holdsAt(closed, at(2_000))).toBe(false)
      expect(holdsAt(at(1_500))(closed)).toBe(true)
    })
  )

  it.effect(
    "holds from validFrom onward when the upper bound is open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const open = yield* decode({ validFrom: 1_000, validTo: null })
      expect(holdsAt(open, at(999))).toBe(false)
      expect(holdsAt(open, at(4_102_444_800_000))).toBe(true)
    })
  )

  it.effect(
    "exposes its fields for spreading into flat rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = { name: "fact", validFrom: 1_000, validTo: null }
      const row = yield* ValidRow.decodeEffect(encoded)
      expect(holdsAt(row, at(1_000))).toBe(true)
      const reencoded = yield* ValidRow.encodeEffect(row)
      expect(reencoded).toStrictEqual(encoded)
    })
  )
})

describe("KnowledgeInterval", () => {
  const decode = S.decodeEffect(KnowledgeInterval)
  const encode = S.encodeEffect(KnowledgeInterval)

  it.effect(
    "round-trips flat epoch-millis columns with a null open end",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const current = yield* decode({ expiredAt: null, recordedAt: 1_000 })
      const expired = yield* decode({ expiredAt: 2_000, recordedAt: 1_000 })
      const currentEncoded = yield* encode(current)
      const expiredEncoded = yield* encode(expired)
      expect(currentEncoded).toStrictEqual({ expiredAt: null, recordedAt: 1_000 })
      expect(expiredEncoded).toStrictEqual({ expiredAt: 2_000, recordedAt: 1_000 })
    })
  )

  it.effect(
    "is known on [recordedAt, expiredAt)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const expired = yield* decode({ expiredAt: 2_000, recordedAt: 1_000 })
      expect(knownAt(expired, at(999))).toBe(false)
      expect(knownAt(expired, at(1_000))).toBe(true)
      expect(knownAt(expired, at(1_999))).toBe(true)
      expect(knownAt(expired, at(2_000))).toBe(false)
      expect(knownAt(at(1_500))(expired)).toBe(true)
    })
  )

  it.effect(
    "is known from recordedAt onward while current",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const current = yield* decode({ expiredAt: null, recordedAt: 1_000 })
      expect(knownAt(current, at(999))).toBe(false)
      expect(knownAt(current, at(4_102_444_800_000))).toBe(true)
    })
  )

  it.effect(
    "exposes its fields for spreading into flat rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = { expiredAt: null, name: "fact", recordedAt: 1_000 }
      const row = yield* KnowledgeRow.decodeEffect(encoded)
      expect(knownAt(row, at(1_000))).toBe(true)
      const reencoded = yield* KnowledgeRow.encodeEffect(row)
      expect(reencoded).toStrictEqual(encoded)
    })
  )
})

describe("interval schema laws", () => {
  it.effect.prop(
    "round-trips schema-derived intervals through their flat columns",
    [Arbitrary.schema(ValidInterval), Arbitrary.schema(KnowledgeInterval)],
    Effect.fnUntraced(function* ([valid, knowledge]): Effect.fn.Return<void, S.SchemaError> {
      const validEncoded = yield* S.encodeEffect(ValidInterval)(valid)
      const validRoundTrip = yield* S.decodeEffect(ValidInterval)(validEncoded)
      const knowledgeEncoded = yield* S.encodeEffect(KnowledgeInterval)(knowledge)
      const knowledgeRoundTrip = yield* S.decodeEffect(KnowledgeInterval)(knowledgeEncoded)
      expect(S.toEquivalence(ValidInterval)(validRoundTrip, valid)).toBe(true)
      expect(S.toEquivalence(KnowledgeInterval)(knowledgeRoundTrip, knowledge)).toBe(true)
    })
  )
})

describe("interval ordering", () => {
  it("rejects empty and inverted intervals", () => {
    assertNone(S.decodeUnknownOption(ValidInterval)({ validFrom: 200, validTo: 100 }))
    assertNone(S.decodeUnknownOption(ValidInterval)({ validFrom: 100, validTo: 100 }))
    assertNone(S.decodeUnknownOption(KnowledgeInterval)({ recordedAt: 200, expiredAt: 100 }))
  })

  it.effect.prop(
    "every decoded interval is ordered",
    [ValidInterval.pipe(S.toEncoded, Arbitrary.schema), KnowledgeInterval.pipe(S.toEncoded, Arbitrary.schema)],
    Effect.fnUntraced(function* ([valid, knowledge]): Effect.fn.Return<void> {
      const v = yield* Effect.exit(S.decodeEffect(ValidInterval)(valid))
      const k = yield* Effect.exit(S.decodeEffect(KnowledgeInterval)(knowledge))
      assertTrue(
        v.pipe(
          Exit.match({
            onFailure: () => true,
            onSuccess: (decoded) => isOrdered({ lower: decoded.validFrom, upper: decoded.validTo })
          })
        )
      )
      assertTrue(
        k.pipe(
          Exit.match({
            onFailure: () => true,
            onSuccess: (decoded) => isOrdered({ lower: decoded.recordedAt, upper: decoded.expiredAt })
          })
        )
      )
    })
  )
})
