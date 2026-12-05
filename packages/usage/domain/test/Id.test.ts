/**
 * The ids the usage model takes: an organization's and a member's text, never empty and at most 64 characters, so the
 * prover tries only ids a real request can carry.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertFalse } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import { Actor } from "@inventory/usage-domain/Actor/Actor.context"
import { AllowanceNotFound } from "@inventory/usage-domain/Allowance/Allowance.rejection"
import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import * as CallTaken from "@inventory/usage-domain/Allowance/events/CallTaken.event"

import * as AllowanceState from "../src/Allowance/Allowance.state.ts"
import { ana } from "./session.ts"

const boundaryId = Str.repeat(64)("a")
const tooLong = Str.repeat(65)("a")

const idBoundary = Effect.fnUntraced(function* <T, Encoded extends object>({
  schema,
  field,
  make
}: {
  readonly schema: S.Codec<T, Encoded>
  readonly field: keyof Encoded
  readonly make: (id: string) => T
}): Effect.fn.Return<void, S.SchemaError> {
  const decoding = new TestSchema.Asserts(schema).decoding()
  yield* Effect.forEach(
    [
      { accepted: "a", refused: "" },
      { accepted: boundaryId, refused: tooLong },
      { accepted: "org_prairie", refused: "not/an/id" }
    ],
    Effect.fnUntraced(function* ({
      accepted,
      refused
    }: {
      readonly accepted: string
      readonly refused: string
    }): Effect.fn.Return<void, S.SchemaError> {
      const valid = make(accepted)
      const encoded = yield* S.encodeEffect(schema)(valid)
      yield* decoding.succeedEffect(encoded, valid)
      const invalid = yield* Effect.result(S.decodeUnknownEffect(schema)({ ...encoded, [field]: refused }))
      assertFailure(Result.mapError(invalid, S.isSchemaError), true)
    }),
    { concurrency: 1, discard: true }
  )
})

describe("the usage model's ids", () => {
  it("rejects malformed organization and member IDs while decoding the actor", () => {
    assertFalse(S.is(Actor)(Struct.assign(ana, { organizationId: "" })))
    assertFalse(S.is(Actor)(Struct.assign(ana, { organizationId: "org north/1" })))
    assertFalse(S.is(Actor)(Struct.assign(ana, { memberId: "" })))
    assertFalse(S.is(Actor)(Struct.assign(ana, { memberId: "invalid member id" })))
  })

  const boundaries = [
    {
      field: "TakeCall.organizationId",
      check: idBoundary({
        schema: TakeCall.Command,
        field: "organizationId",
        make: (id) =>
          TakeCall.Command.make({
            organizationId: OrganizationId.make(id),
            purpose: "View"
          })
      })
    },
    {
      field: "CallTaken.organizationId",
      check: idBoundary({
        schema: CallTaken.Event,
        field: "organizationId",
        make: (id) =>
          CallTaken.Event.make({
            organizationId: OrganizationId.make(id),
            day: DateTime.makeUnsafe(0),
            by: ana.memberId,
            purpose: "View"
          })
      })
    },
    {
      field: "CallTaken.by",
      check: idBoundary({
        schema: CallTaken.Event,
        field: "by",
        make: (id) =>
          CallTaken.Event.make({
            organizationId: ana.organizationId,
            day: DateTime.makeUnsafe(0),
            by: MemberId.make(id),
            purpose: "View"
          })
      })
    },
    {
      field: "Actor.organizationId",
      check: idBoundary({
        schema: Actor,
        field: "organizationId",
        make: (id) => Actor.make(Struct.assign(ana, { organizationId: OrganizationId.make(id) }))
      })
    },
    {
      field: "Actor.memberId",
      check: idBoundary({
        schema: Actor,
        field: "memberId",
        make: (id) => Actor.make(Struct.assign(ana, { memberId: MemberId.make(id) }))
      })
    },
    {
      field: "Counting.organizationId",
      check: idBoundary({
        schema: AllowanceState.Counting,
        field: "organizationId",
        make: (id) =>
          AllowanceState.Counting.make({
            organizationId: OrganizationId.make(id),
            day: DateTime.makeUnsafe(0),
            taken: 1
          })
      })
    }
  ]

  it.effect.each(boundaries)("$field accepts 64 characters and refuses 65", ({ check }) => check)
})

describe("the usage data schemas", () => {
  it("generate valid IDs, actors, allowance states, view counts, commands, events and rejections", () => {
    new TestSchema.Asserts(OrganizationId).arbitrary().verifyGeneration()
    new TestSchema.Asserts(MemberId).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Actor).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceState.State).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceState.Fresh).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceState.Counting).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceState.UtcDay).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceTodayState).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TakeCall.Command).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CallTaken.Event).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TakeCall.DayUsedUp).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TakeCall.NotPermitted).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceNotFound).arbitrary().verifyGeneration()
  })

  it.effect(
    "reads historical call purposes and writes them in the current vocabulary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const fields = yield* S.encodeEffect(CallTaken.Event)(
        CallTaken.Event.make({
          organizationId: ana.organizationId,
          day: DateTime.makeUnsafe(0),
          by: ana.memberId,
          purpose: "View"
        })
      )
      const decode = S.decodeUnknownEffect(CallTaken.Event)
      const encode = S.encodeEffect(CallTaken.Event)
      // literal-case: these are the three historical event encodings
      for (const [previous, current] of [
        ["view", "View"],
        ["check", "Check"],
        ["suggest", "Suggest"]
      ]) {
        const event = yield* decode({ ...fields, purpose: previous })
        const encoded = yield* encode(event)
        expect(event.purpose).toBe(current)
        expect(encoded).toEqual({ ...fields, purpose: current })
      }
    })
  )

  it.effect("the allowance state codec round-trips its values", () =>
    new TestSchema.Asserts(AllowanceState.State).verifyRoundTripEffect()
  )

  it.effect("the UTC epoch day codec round-trips its values", () =>
    new TestSchema.Asserts(AllowanceState.UtcDay).verifyRoundTripEffect()
  )

  it.effect("the view count codec round-trips its values", () =>
    new TestSchema.Asserts(AllowanceTodayState).verifyRoundTripEffect()
  )

  it.effect(
    "the allowance state codec decodes and distinguishes both tagged cases",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(AllowanceState.State).decoding()
      const fresh = AllowanceState.Fresh.make({})
      const counting = AllowanceState.Counting.make({
        organizationId: ana.organizationId,
        day: DateTime.makeUnsafe(0),
        taken: 1
      })
      yield* decoding.succeedEffect(fresh)
      yield* decoding.succeedEffect(Struct.assign(counting, { day: 0 }), counting)
      expect(AllowanceState.guards.Fresh(fresh)).toBe(true)
      expect(AllowanceState.guards.Fresh(counting)).toBe(false)
      expect(AllowanceState.guards.Counting(counting)).toBe(true)
      expect(AllowanceState.guards.Counting(fresh)).toBe(false)
    })
  )

  it.effect(
    "UTC epoch days include zero and negative integers and exclude fractions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoding = new TestSchema.Asserts(AllowanceState.UtcDay).decoding()
      yield* decoding.succeedEffect(0, DateTime.makeUnsafe("1970-01-01"))
      yield* decoding.succeedEffect(-1, DateTime.makeUnsafe("1969-12-31"))
      yield* decoding.succeedEffect(1, DateTime.makeUnsafe("1970-01-02"))
      yield* decoding.succeedEffect(20_783, DateTime.makeUnsafe("2026-11-26"))
      const decodeDay = S.decodeEffect(AllowanceState.UtcDay)
      const encodeDay = S.encodeEffect(AllowanceState.UtcDay)
      for (const valid of [-100_000_000, 100_000_000]) {
        const encoded = yield* decodeDay(valid).pipe(Effect.flatMap(encodeDay))
        expect(encoded).toBe(valid)
      }
      for (const invalid of [-100_000_001, 0.5, 100_000_001]) {
        const result = yield* Effect.result(decodeDay(invalid))
        assertFailure(Result.mapError(result, S.isSchemaError), true)
      }
      const midday = DateTime.makeUnsafe("1970-01-01T12:00:00Z")
      const encodedMidday = yield* midday.pipe(encodeDay, Effect.result)
      assertFailure(Result.mapError(encodedMidday, S.isSchemaError), true)
    })
  )

  it.effect(
    "the view count accepts zero and one past the limit but refuses negative counts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(AllowanceTodayState).decoding()
      yield* decoding.succeedEffect(
        { day: 0, taken: 0 },
        AllowanceTodayState.make({ day: DateTime.makeUnsafe(0), taken: 0 })
      )
      const overLimit = { day: DateTime.makeUnsafe(0), taken: dailyModelCalls + 1 }
      yield* decoding.succeedEffect({ day: 0, taken: overLimit.taken }, AllowanceTodayState.make(overLimit))
      const negative = yield* Effect.result(S.decodeEffect(AllowanceTodayState)({ day: 0, taken: -1 }))
      assertFailure(Result.mapError(negative, S.isSchemaError), true)
    })
  )
})
