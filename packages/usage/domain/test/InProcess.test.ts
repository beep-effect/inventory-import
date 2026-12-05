/**
 * The first call that moved to a model's Api, tested on the support alone (tests-10, `inProcess.ts`): the server's
 * take of a model call, as a member of one organization, forty times on one UTC day and refused the forty-first, with
 * the other organization's count untouched. No workerd, no HTTP, no in-memory twin: the model on its memory host, and
 * each client acting as the member the test names.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import * as TestClock from "effect/testing/TestClock"

import type { AtLeast } from "@alchemy.run/domain/Query"
import { expectTypeOf } from "vitest"

import type { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import { DayUsedUp } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { inProcess, usageInMemory } from "./inProcess.ts"
import { ana, hal } from "./session.ts"

/** Thursday 2026-11-26, 10:00 UTC, as milliseconds: day 20,783 since 1970-01-01. */
const thursdayMorning = DateTime.toEpochMillis(DateTime.makeUnsafe("2026-11-26T10:00:00.000Z"))

type TakeCallEffect = ReturnType<Effect.Success<typeof UsageServerApi.Client>["TakeCall"]>
type AllowanceReadEffect = ReturnType<Effect.Success<typeof UsageMemberApi.Client>["AllowanceToday"]["get"]>

describe("the usage model's Apis in process, as one member", () => {
  it.effect(
    "take forty calls for the member's organization in a day, refuse the forty-first, and leave another's",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<TakeCallEffect | AllowanceReadEffect>,
      Scope.Scope
    > {
      yield* TestClock.setTime(thursdayMorning)
      const hostLayer = yield* usageInMemory
      const host = yield* Layer.build(hostLayer)
      const asMember = <ROut, RIn>(client: Layer.Layer<ROut, never, RIn>) =>
        Effect.provide(Layer.provide(client, Layer.succeedContext(host)))
      const takeAs = (actor: typeof ana) =>
        Effect.service(UsageServerApi.Client).pipe(
          Effect.flatMap((usage) => usage.TakeCall({ organizationId: actor.organizationId, purpose: "View" })),
          asMember(inProcess(UsageServerApi, actor)),
          Effect.scoped
        )
      const taken = yield* Effect.forEach(
        A.makeBy(40, () => ana),
        takeAs,
        { concurrency: 1 }
      )
      const refused = yield* Effect.result(takeAs(ana))
      assertFailure(refused, DayUsedUp.make({ day: DateTime.makeUnsafe("2026-11-26") }))
      // The other organization: nothing taken from it, and its first call counts one.
      type AllowanceRead = Effect.Effect<Effect.Success<AllowanceReadEffect>, Effect.Error<AllowanceReadEffect>>
      const readAs: {
        (after: ReadonlyArray<AtLeast>): (actor: typeof hal) => AllowanceRead
        (actor: typeof hal, after: ReadonlyArray<AtLeast>): AllowanceRead
      } = dual(2, (actor: typeof hal, after: ReadonlyArray<AtLeast>): AllowanceRead =>
        Effect.service(UsageMemberApi.Client).pipe(
          Effect.flatMap((usage) => usage.AllowanceToday.get(actor.organizationId, { atLeast: after })),
          asMember(inProcess(UsageMemberApi, actor)),
          Effect.scoped
        )
      )
      const untouched = yield* readAs(hal, [])
      const first = yield* takeAs(hal)
      const harbor = yield* readAs(hal, [first])
      const prairie = yield* readAs(ana, A.takeRight(taken, 1))
      expect([untouched, harbor, prairie]).toEqual([
        null,
        AllowanceTodayState.make({ day: DateTime.makeUnsafe("2026-11-26"), taken: 1 }),
        AllowanceTodayState.make({ day: DateTime.makeUnsafe("2026-11-26"), taken: 40 })
      ])
    })
  )

  it("cannot reach the model with its session left out: a client without it still needs it", () => {
    const asAna = inProcess(UsageServerApi, ana)
    expectTypeOf<
      Extract<Layer.Services<typeof UsageServerApi.layerClientInProcess>, Session>
    >().toEqualTypeOf<Session>()
    expectTypeOf<Extract<Layer.Services<typeof asAna>, Session>>().toEqualTypeOf<never>()
  })

  it("cannot be built as a client without saying who calls: the session's client half is required", () => {
    // `requiredForClient` (Benjamin, 2026-11-28, "Yes, required"): each Api's client needs the half, and a client
    // given it here needs it no more.
    type Half = RpcMiddleware.ForClient<Session>
    expectTypeOf<Extract<Layer.Services<typeof UsageServerApi.layerClientInProcess>, Half>>().toEqualTypeOf<Half>()
    expectTypeOf<Extract<Layer.Services<typeof UsageMemberApi.layerClient>, Half>>().toEqualTypeOf<Half>()
    const asAna = inProcess(UsageMemberApi, ana)
    expectTypeOf<Extract<Layer.Services<typeof asAna>, Half>>().toEqualTypeOf<never>()
  })
})

const AsAna = UsageServerApi.pipe(
  inProcess(ana),
  Layer.merge(inProcess(UsageMemberApi, ana)),
  Layer.provide(Layer.unwrap(usageInMemory))
)

type ServerClient = Context.Service.Shape<typeof UsageServerApi.Client>
type MemberClient = Context.Service.Shape<typeof UsageMemberApi.Client>

layer(AsAna)("the usage model across midnight UTC", (it) => {
  it.effect(
    "takes the next call at midnight after the previous day's forty were used",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<ServerClient["TakeCall"]>>
      | Effect.Error<ReturnType<MemberClient["AllowanceToday"]["get"]>>,
      Layer.Success<typeof AsAna>
    > {
      const midnight = Date.UTC(2026, 10, 27)
      yield* TestClock.setTime(midnight - 1)
      const server = yield* UsageServerApi.Client
      const member = yield* UsageMemberApi.Client
      const take = server.TakeCall({ organizationId: ana.organizationId, purpose: "View" })
      yield* Effect.replicateEffect(take, 40, { discard: true })
      const refused = yield* take.pipe(Effect.result)
      expect(refused).toEqual(Result.fail(DayUsedUp.make({ day: DateTime.makeUnsafe("2026-11-26") })))

      yield* TestClock.adjust(1)
      const next = yield* take
      const allowance = yield* member.AllowanceToday.get(ana.organizationId, { atLeast: [next] })
      expect(allowance).toEqual({ day: DateTime.makeUnsafe("2026-11-27"), taken: 1 })
    })
  )
})
