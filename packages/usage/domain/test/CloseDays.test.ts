/**
 * The daily closing as the model Worker's cron runs it, on the usage model in memory: three calls on Thursday, the
 * clock past midnight UTC, `closeEndedDays` sends one `CloseDay` and the history holds Thursday's three; run again it
 * sends nothing new to close, and a day still running is never sent. The one thing not to break: a second fire of the
 * cron closes nothing twice.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import type * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"

import type * as Domain from "@alchemy.run/domain"

import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { AllowanceDays, ClosedDay, DaysToClose } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
import { closeEndedDays } from "@inventory/usage-domain/Allowance/CloseDays.rules"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"

import { inProcess, usageInMemory } from "./inProcess.ts"
import { ana, hal } from "./session.ts"

const thursdayMorning = DateTime.toEpochMillis(DateTime.makeUnsafe("2026-11-26T09:00:00.000Z"))
const thursdayNight = DateTime.toEpochMillis(DateTime.makeUnsafe("2026-11-26T23:59:00.000Z"))
const fridayAfterMidnight = DateTime.toEpochMillis(DateTime.makeUnsafe("2026-11-27T00:05:00.000Z"))

/** The usage model in memory, and a server client acting as Ana, composed once for every test here. */
const AsAnaOnTheHost = UsageServerApi.pipe(inProcess(ana), Layer.provideMerge(Layer.unwrap(usageInMemory)))

type ServerClient = Context.Service.Shape<typeof UsageServerApi.Client>

layer(AsAnaOnTheHost)("the daily closing of the day's model calls", (it) => {
  it.effect(
    "closes a finished day once with its count, and never a day still running",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<ServerClient["TakeCall"]>>
      | Domain.ConsistencyTimeout
      | Domain.WaitTimeout
      | StorageUnavailable,
      Layer.Success<typeof AsAnaOnTheHost>
    > {
      yield* TestClock.setTime(thursdayMorning)
      const server = yield* UsageServerApi.Client
      const toClose = yield* DaysToClose
      const closedDays = yield* AllowanceDays
      const take = server.TakeCall({ organizationId: ana.organizationId, purpose: "View" })
      yield* Effect.replicateEffect(take, 3, { discard: true })
      const allowances = yield* Allowance
      yield* allowances
        .send(TakeCall.Command.make({ organizationId: hal.organizationId, purpose: "View" }), {
          commandId: "harbor-thursday"
        })
        .pipe(Effect.provideService(CurrentActor, hal), Effect.orDie)
      // Both organizations now have a Thursday to close.
      yield* toClose.waitFor("All", { open: { length: { equals: 2 } } }, { timeout: "5 seconds" })

      // Before midnight the day is still running: nothing is sent.
      yield* TestClock.setTime(thursdayNight)
      const beforeMidnight = yield* closeEndedDays()
      expect(beforeMidnight).toBe(0)

      yield* TestClock.setTime(fridayAfterMidnight)
      const other = yield* closeEndedDays({
        write: ({ organizationId, run }) =>
          organizationId === ana.organizationId ? Effect.succeedNone : Effect.asSome(run)
      })
      expect(other).toBe(1)
      yield* closedDays.waitFor(
        Allowance.ref(hal.organizationId),
        { days: { length: { equals: 1 } } },
        { timeout: "5 seconds" }
      )
      yield* toClose.waitFor("All", { open: { length: { equals: 1 } } }, { timeout: "5 seconds" })
      const afterMidnight = yield* closeEndedDays()
      expect(afterMidnight).toBe(1)
      const history = yield* closedDays.waitFor(
        Allowance.ref(ana.organizationId),
        { days: { length: { equals: 1 } } },
        { timeout: "5 seconds" }
      )
      expect(history.days).toEqual([ClosedDay.make({ day: DateTime.makeUnsafe("2026-11-26"), calls: 3 })])
      yield* toClose.waitFor("All", { open: { isEmpty: true } }, { timeout: "5 seconds" })

      // A second fire finds nothing left to close.
      const again = yield* closeEndedDays()
      expect(again).toBe(0)
    }),
    60_000
  )
})
