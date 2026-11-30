/**
 * The ids the usage model takes: an organization's and a member's text, never empty and at most 64 characters, so the
 * prover tries only ids a real request can carry.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import { Actor } from "@inventory/usage-domain/Actor/Actor.context"
import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import * as CallTaken from "@inventory/usage-domain/Allowance/events/CallTaken.event"

import * as AllowanceState from "../src/Allowance/Allowance.state.ts"
import { IdText } from "../src/values/IdText.value.ts"
import { ana } from "./session.ts"

const boundaryId = Str.repeat(64)("a")
const tooLong = Str.repeat(65)("a")

const idBoundary = Effect.fnUntraced(function* <T, Encoded extends object>({
  schema,
  field,
  valid
}: {
  readonly schema: S.Codec<T, Encoded>
  readonly field: keyof Encoded
  readonly valid: T
}): Effect.fn.Return<void, S.SchemaError> {
  const encoded = yield* S.encodeEffect(schema)(valid)
  yield* new TestSchema.Asserts(schema).decoding().succeedEffect(encoded, valid)
  const refused = yield* Effect.result(S.decodeUnknownEffect(schema)({ ...encoded, [field]: tooLong }))
  expect(Result.isFailure(refused)).toBe(true)
})

describe("the usage model's ids", () => {
  it("refuses an empty organization id on a command, an event and an actor", () => {
    // A case's own `make` checks its fields: an id it refuses is never built.
    expect(() => TakeCall.Command.make({ organizationId: "", purpose: "view" })).toThrow()
    expect(() => CallTaken.Event.make({ organizationId: "", day: 0, by: "ana", purpose: "view" })).toThrow()
    expect(S.is(Actor)({ organizationId: "", memberId: "ana", role: "editor" })).toBe(false)
  })

  it("refuses an empty member id", () => {
    expect(() => CallTaken.Event.make({ organizationId: "org_prairie", day: 0, by: "", purpose: "view" })).toThrow()
    expect(S.is(Actor)({ organizationId: "org_prairie", memberId: "", role: "editor" })).toBe(false)
  })

  it("builds a command and an event whose ids are not empty", () => {
    expect(TakeCall.Command.make({ organizationId: "org_prairie", purpose: "view" }).organizationId).toBe("org_prairie")
    expect(CallTaken.Event.make({ organizationId: "org_prairie", day: 0, by: "ana", purpose: "view" }).by).toBe("ana")
  })

  const boundaries = [
    {
      field: "TakeCall.organizationId",
      check: idBoundary({
        schema: TakeCall.Command,
        field: "organizationId",
        valid: TakeCall.Command.make({
          organizationId: boundaryId,
          purpose: "view"
        })
      })
    },
    {
      field: "CallTaken.organizationId",
      check: idBoundary({
        schema: CallTaken.Event,
        field: "organizationId",
        valid: CallTaken.Event.make({
          organizationId: boundaryId,
          day: 0,
          by: ana.memberId,
          purpose: "view"
        })
      })
    },
    {
      field: "CallTaken.by",
      check: idBoundary({
        schema: CallTaken.Event,
        field: "by",
        valid: CallTaken.Event.make({
          organizationId: ana.organizationId,
          day: 0,
          by: boundaryId,
          purpose: "view"
        })
      })
    },
    {
      field: "Actor.organizationId",
      check: idBoundary({
        schema: Actor,
        field: "organizationId",
        valid: Actor.make({ ...ana, organizationId: boundaryId })
      })
    },
    {
      field: "Actor.memberId",
      check: idBoundary({ schema: Actor, field: "memberId", valid: Actor.make({ ...ana, memberId: boundaryId }) })
    },
    {
      field: "Counting.organizationId",
      check: idBoundary({
        schema: AllowanceState.Counting,
        field: "organizationId",
        valid: AllowanceState.Counting.make({
          organizationId: boundaryId,
          day: 0,
          taken: 1
        })
      })
    }
  ]

  for (const { field, check } of boundaries) {
    it.effect(`${field} accepts 64 characters and refuses 65`, () => check)
  }
})

describe("the usage data schemas", () => {
  it("generate valid IDs, actors, allowance states and view counts", () => {
    new TestSchema.Asserts(IdText).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Actor).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceState.State).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceState.Fresh).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceState.Counting).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AllowanceTodayState).arbitrary().verifyGeneration()
  })

  it.effect(
    "the allowance state codec decodes and distinguishes both tagged cases",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(AllowanceState.State).decoding()
      const fresh = AllowanceState.Fresh.make({})
      const counting = AllowanceState.Counting.make({ organizationId: ana.organizationId, day: 0, taken: 1 })
      yield* decoding.succeedEffect(fresh)
      yield* decoding.succeedEffect(counting)
      expect(AllowanceState.guards.Fresh(fresh)).toBe(true)
      expect(AllowanceState.guards.Fresh(counting)).toBe(false)
      expect(AllowanceState.guards.Counting(counting)).toBe(true)
      expect(AllowanceState.guards.Counting(fresh)).toBe(false)
    })
  )

  it.effect(
    "the view count accepts zero and one past the limit but refuses negative counts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(AllowanceTodayState).decoding()
      yield* decoding.succeedEffect({ day: 0, taken: 0 }, AllowanceTodayState.make({ day: 0, taken: 0 }))
      const overLimit = { day: 0, taken: dailyModelCalls + 1 }
      yield* decoding.succeedEffect(overLimit, AllowanceTodayState.make(overLimit))
      const negative = yield* Effect.result(S.decodeEffect(AllowanceTodayState)({ day: 0, taken: -1 }))
      expect(Result.isFailure(negative)).toBe(true)
    })
  )
})
