/**
 * The daily closing as the model Worker's cron runs it, on the usage model in memory: three calls on Thursday, the
 * clock past midnight UTC, `closeEndedDays` sends one `CloseDay` and the history holds Thursday's three; run again it
 * sends nothing new to close, and a day still running is never sent. The one thing not to break: a second fire of the
 * cron closes nothing twice.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import type * as Domain from "@alchemy.run/domain"

import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { AllowanceDays, ClosedDay, DaysToClose } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
import { closeEndedDays } from "@inventory/usage-domain/Allowance/CloseDays.rules"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"

import { inProcess, usageInMemory } from "./inProcess.ts"
import { ana } from "./session.ts"

const thursdayMorning = DateTime.toEpochMillis(DateTime.makeUnsafe("2026-11-26T09:00:00.000Z"))
const thursdayNight = DateTime.toEpochMillis(DateTime.makeUnsafe("2026-11-26T23:59:00.000Z"))
const fridayAfterMidnight = DateTime.toEpochMillis(DateTime.makeUnsafe("2026-11-27T00:05:00.000Z"))

type TakeCallEffect = ReturnType<Effect.Success<typeof UsageServerApi.Client>["TakeCall"]>

describe("the daily closing of the day's model calls", () => {
  it.effect(
    "closes a finished day once with its count, and never a day still running",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<TakeCallEffect> | Domain.ConsistencyTimeout | Domain.WaitTimeout,
      Scope.Scope
    > {
      yield* TestClock.setTime(thursdayMorning)
      const hostLayer = yield* usageInMemory
      const host = yield* Layer.build(hostLayer)
      const inHost = Effect.provideContext(host)
      const take = Effect.service(UsageServerApi.Client).pipe(
        Effect.flatMap((usage) => usage.TakeCall({ organizationId: ana.organizationId, purpose: "View" })),
        Effect.provide(Layer.provide(inProcess(UsageServerApi, ana), Layer.succeedContext(host))),
        Effect.scoped
      )
      yield* Effect.replicateEffect(take, 3, { discard: true })
      const toClose = yield* DaysToClose.pipe(inHost)
      const closedDays = yield* AllowanceDays.pipe(inHost)
      // The cron's list holds Thursday once the calls reach it.
      yield* toClose.waitFor("All", { open: { length: { equals: 1 } } }, { timeout: "5 seconds" })

      // Before midnight the day is still running: nothing is sent.
      yield* TestClock.setTime(thursdayNight)
      const beforeMidnight = yield* closeEndedDays().pipe(inHost)
      expect(beforeMidnight).toBe(0)

      yield* TestClock.setTime(fridayAfterMidnight)
      const afterMidnight = yield* closeEndedDays().pipe(inHost)
      expect(afterMidnight).toBe(1)
      const history = yield* closedDays.waitFor(
        Allowance.ref(ana.organizationId),
        { days: { length: { equals: 1 } } },
        { timeout: "5 seconds" }
      )
      expect(history.days).toEqual([ClosedDay.make({ day: DateTime.makeUnsafe("2026-11-26"), calls: 3 })])
      yield* toClose.waitFor("All", { open: { isEmpty: true } }, { timeout: "5 seconds" })

      // A second fire finds nothing left to close.
      const again = yield* closeEndedDays().pipe(inHost)
      expect(again).toBe(0)
    }),
    60_000
  )
})
