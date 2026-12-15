/**
 * What is left and used of the day's calls, as the server and the admin's page read them from `AllowanceToday`: forty
 * less what the state's day took when that day is today, and all forty on any other day, so after midnight UTC the
 * count reads full, and none used, before anyone takes a call. And the day number `dayOf` gives is the one the allowance counts against.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"

import { Story } from "@alchemy.run/domain/Story"

import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import { CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { dayOf } from "@inventory/usage-domain/Allowance/Allowance.state"
import { leftOn, usedOn } from "@inventory/usage-domain/Allowance/AllowanceLeft.rules"
import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import * as CallTaken from "@inventory/usage-domain/Allowance/events/CallTaken.event"
import * as DayClosed from "@inventory/usage-domain/Allowance/events/DayClosed.event"
import { Usage } from "@inventory/usage-domain/Usage.model"

import { AllowanceTodayAnyone, ana } from "./session.ts"

const lastMinute = DateTime.makeUnsafe("2026-11-26T23:59:59.999Z")
const midnight = DateTime.makeUnsafe("2026-11-27T00:00:00.000Z")
const thursday = dayOf(lastMinute)

describe("leftOn", () => {
  it("is forty less what today took, for every count from none to one past the limit", () => {
    const left = A.map(A.range(0, dailyModelCalls + 1), (taken) =>
      leftOn(AllowanceTodayState.make({ day: thursday, taken }), thursday)
    )
    expect(left).toEqual([...A.reverse(A.range(0, dailyModelCalls)), 0])
  })

  it("reads all forty on the day after, though the state still holds the day before's forty", () => {
    expect(DateTime.formatIsoDateUtc(dayOf(lastMinute))).toBe("2026-11-26")
    expect(DateTime.formatIsoDateUtc(dayOf(midnight))).toBe("2026-11-27")
    expect(leftOn(AllowanceTodayState.make({ day: thursday, taken: dailyModelCalls }), dayOf(lastMinute))).toBe(0)
    expect(leftOn(AllowanceTodayState.make({ day: thursday, taken: dailyModelCalls }), dayOf(midnight))).toBe(
      dailyModelCalls
    )
  })

  it("reads all forty for an allowance that has taken no call", () => {
    expect(leftOn(AllowanceTodayState.make({ day: DateTime.makeUnsafe(0), taken: 0 }), thursday)).toBe(dailyModelCalls)
  })

  // The view's day comes from the host that took the call and `today` from the reader's clock, so right at midnight
  // the state can hold a day later than the reader's. `decide` counts a clock behind against the stored day, and so
  // does this: what the later day took, never a full day.
  it("counts a state one day ahead of the reader's clock against that day, as decide does", () => {
    expect(leftOn(AllowanceTodayState.make({ day: midnight, taken: dailyModelCalls }), thursday)).toBe(0)
    expect(leftOn(AllowanceTodayState.make({ day: midnight, taken: 1 }), thursday)).toBe(dailyModelCalls - 1)
  })

  it("is the same data-first and in a pipe", () => {
    expect(leftOn(thursday)(AllowanceTodayState.make({ day: thursday, taken: 3 }))).toBe(
      leftOn(AllowanceTodayState.make({ day: thursday, taken: 3 }), thursday)
    )
  })
})

describe("usedOn", () => {
  it("is what today took, and with leftOn makes the day's forty, for every count up to the limit", () => {
    const counts = A.map(A.range(0, dailyModelCalls), (taken) => {
      const state = AllowanceTodayState.make({ day: thursday, taken })
      return [usedOn(state, thursday), usedOn(state, thursday) + leftOn(state, thursday)]
    })
    expect(counts).toEqual(A.map(A.range(0, dailyModelCalls), (taken) => [taken, dailyModelCalls]))
  })

  it("reads none used after midnight UTC, though the state still holds the day before's forty", () => {
    const state = AllowanceTodayState.make({ day: thursday, taken: dailyModelCalls })
    expect([usedOn(state, dayOf(lastMinute)), usedOn(state, dayOf(midnight))]).toEqual([dailyModelCalls, 0])
  })

  it("counts a state one day ahead of the reader's clock as used, as leftOn does", () => {
    expect(usedOn(AllowanceTodayState.make({ day: midnight, taken: 3 }), thursday)).toBe(3)
  })

  it("is the same data-first and in a pipe", () => {
    const state = AllowanceTodayState.make({ day: thursday, taken: 5 })
    expect(usedOn(thursday)(state)).toBe(usedOn(state, thursday))
  })
})

describe("dayOf", () => {
  it("uses day minus one until midnight at the UTC epoch", () => {
    expect(DateTime.formatIso(dayOf(DateTime.makeUnsafe("1969-12-31T23:59:59.999Z")))).toBe("1969-12-31T00:00:00.000Z")
    expect(DateTime.toEpochMillis(dayOf(DateTime.makeUnsafe(0)))).toBe(0)
  })

  // The command uses the same UTC day calculation when it stamps the event.
  it.effect("names the day the allowance counts a call against, on either side of midnight UTC", () =>
    Story.make(Usage, { layer: AllowanceTodayAnyone })(
      Story.provide(CurrentActor, ana),
      Story.clock(DateTime.toEpochMillis(lastMinute)),
      Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
      Story.then(
        Allowance.ref(ana.organizationId),
        CallTaken.Event.make({
          organizationId: ana.organizationId,
          day: dayOf(lastMinute),
          by: ana.memberId,
          purpose: "View"
        })
      ),
      Story.clock(DateTime.toEpochMillis(midnight)),
      Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
      Story.then(
        Allowance.ref(ana.organizationId),
        // The first call of the new day closes the day before it, then counts its own.
        DayClosed.Event.make({ organizationId: ana.organizationId, day: dayOf(lastMinute), calls: 1 }),
        CallTaken.Event.make({
          organizationId: ana.organizationId,
          day: dayOf(midnight),
          by: ana.memberId,
          purpose: "View"
        })
      )
    )
  )
})
