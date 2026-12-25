/**
 * The daily closing as the model Worker's cron runs it, on the hosted models over the memory host with the clock
 * moved: a fire while the day runs closes nothing, the fire after midnight UTC closes the day with its count, and a
 * second fire closes nothing more. The program only: `Retention.test.ts` fires the trigger that starts it.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { HostedModels } from "@inventory/model-app/Models"
import { CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { AllowanceDays, ClosedDay, DaysToClose } from "@inventory/usage-domain/Allowance/AllowanceDays.view"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"

import { closeDaysOnCron } from "../src/DayClose.host.ts"
import { ana } from "./support/binding.ts"
import { hostedOn } from "./support/catalog.ts"

/** The hosted models on a memory host that stamps each command from the test's clock. */
const HostedOnTestClock = Layer.unwrap(
  Effect.clockWith((clock) =>
    InMemory.make({ now: () => clock.currentTimeMillisUnsafe() }).layer.pipe(hostedOn, Effect.succeed)
  )
)

/** Move the clock to `instant` and run the closing there, as Cloudflare's fire at that time does. */
const fireAt = Effect.fnUntraced(function* (instant: string): Effect.fn.Return<void, never, HostedModels> {
  yield* DateTime.makeUnsafe(instant).pipe(DateTime.toEpochMillis, TestClock.setTime)
  yield* closeDaysOnCron()
})

/** What each fire so far said it sent, in order. */
const saidPerFire = Effect.map(TestConsole.logLines, (lines) =>
  A.filter(A.map(lines, String), Str.includes("Day close sent CloseDay for"))
)

layer(HostedOnTestClock)("the day's closing on the model Worker's cron", (it) => {
  it.effect(
    "closes a finished day once with its count, and never the day still running",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels> {
      const { usage } = yield* HostedModels
      yield* DateTime.makeUnsafe("2026-11-26T09:00:00.000Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
      yield* Effect.gen(function* () {
        const allowances = yield* Allowance
        const toClose = yield* DaysToClose
        const closedDays = yield* AllowanceDays
        const command = TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })
        yield* Effect.forEach(
          ["thursday-1", "thursday-2"],
          (commandId) => allowances.send(command, { commandId }).pipe(Effect.provideService(CurrentActor, ana)),
          { concurrency: 1, discard: true }
        )
        yield* toClose.waitFor("All", { open: { length: { equals: 1 } } }, { timeout: "5 seconds" })

        yield* fireAt("2026-11-26T23:59:00.000Z")
        yield* fireAt("2026-11-27T00:05:00.000Z")
        const history = yield* closedDays.waitFor(
          Allowance.ref(ana.organizationId),
          { days: { length: { equals: 1 } } },
          { timeout: "5 seconds" }
        )
        expect(history.days).toEqual([ClosedDay.make({ day: DateTime.makeUnsafe("2026-11-26"), calls: 2 })])
        yield* toClose.waitFor("All", { open: { isEmpty: true } }, { timeout: "5 seconds" })

        yield* fireAt("2026-11-27T00:06:00.000Z")
        const said = yield* saidPerFire
        expect(said).toEqual([
          expect.stringContaining("for 0 finished days"),
          expect.stringContaining("for 1 finished days"),
          expect.stringContaining("for 0 finished days")
        ])
      }).pipe(Effect.provideContext(usage), Effect.orDie)
    }),
    60_000
  )
})
