/**
 * The first call that moved to a model's Api, tested on the support alone (tests-10, `inProcess.ts`): the server's
 * take of a model call, as a member of one organization, forty times on one UTC day and refused the forty-first, with
 * the other organization's count untouched. No workerd, no HTTP, no in-memory twin: the model on its memory host, and
 * each client acting as the member the test names.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import type { RpcClientError } from "effect/rpc/RpcClientError"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import type * as Domain from "@alchemy.run/domain"
import type { AtLeast } from "@alchemy.run/domain/Query"
import { expectTypeOf } from "vitest"

import type { NotSignedIn } from "@inventory/kernel/AccessError"
import type { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import type { AllowanceNotFound } from "@inventory/usage-domain/Allowance/Allowance.rejection"
import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import type { NotPermitted } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { DayUsedUp } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { inProcess, usageInMemory } from "./inProcess.ts"
import { ana, hal } from "./session.ts"

/** Thursday 2026-11-26, 10:00 UTC, as milliseconds: day 20,783 since 1970-01-01. */
const thursdayMorning = Date.UTC(2026, 10, 26, 10)

layer(usageInMemory(thursdayMorning))("the usage model's Apis in process, as one member", (it) => {
  it.effect(
    "take forty calls for the member's organization in a day, refuse the forty-first, and leave another's",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      DayUsedUp | NotPermitted | AllowanceNotFound | NotSignedIn | Domain.ConsistencyTimeout | RpcClientError,
      Layer.Success<ReturnType<typeof usageInMemory>> | Scope.Scope
    > {
      const anaServer = yield* Layer.build(inProcess(UsageServerApi, ana)).pipe(
        Effect.map(Context.get(UsageServerApi.Client))
      )
      const halServer = yield* Layer.build(inProcess(UsageServerApi, hal)).pipe(
        Effect.map(Context.get(UsageServerApi.Client))
      )
      const anaMember = yield* Layer.build(inProcess(UsageMemberApi, ana)).pipe(
        Effect.map(Context.get(UsageMemberApi.Client))
      )
      const halMember = yield* Layer.build(inProcess(UsageMemberApi, hal)).pipe(
        Effect.map(Context.get(UsageMemberApi.Client))
      )

      const takeAna = anaServer.TakeCall({ organizationId: ana.organizationId, purpose: "view" })
      const taken = yield* Effect.forEach(A.range(1, 40), () => takeAna, { concurrency: 1 })
      expect(taken).toHaveLength(40)
      const refused = yield* Effect.result(takeAna)
      assertFailure(refused, DayUsedUp.make({ day: 20_783 }))

      const readAs = (
        client: Context.Service.Shape<typeof UsageMemberApi.Client>,
        actor: typeof hal,
        after: ReadonlyArray<AtLeast>
      ) => client.AllowanceToday.get(actor.organizationId, { atLeast: after })

      const untouched = yield* readAs(halMember, hal, [])
      const first = yield* halServer.TakeCall({ organizationId: hal.organizationId, purpose: "view" })
      const harbor = yield* readAs(halMember, hal, [first])
      const prairie = yield* readAs(anaMember, ana, A.takeRight(taken, 1))
      expect([untouched, harbor, prairie]).toEqual([
        null,
        AllowanceTodayState.make({ day: 20_783, taken: 1 }),
        AllowanceTodayState.make({ day: 20_783, taken: 40 })
      ])
    }, Effect.scoped)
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
