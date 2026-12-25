/**
 * The allowance's days as stories on the model in memory. The stories send commands with the story's clock set:
 * forty calls in a UTC day, the forty-first refused and nothing recorded, the count back at 1 on the first call after
 * midnight UTC (decision 25), that call closing the day before it, a second organization's own count, a viewer
 * taking only the table assistant's call, a member of another organization refused, the role asked before the
 * organization, and a call stored for the model check still counted against its day. Each story reads
 * `AllowanceToday` too, the count a member's screen would follow. The one thing not to break: a story fails on a
 * rejection no `rejected` names and on an event no `then` names, so a refused take is shown to record nothing.
 * Direct replay also covers a call on a closed day and a later call with no closing event between days.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import { MemberId } from "@inventory/kernel/Ids"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import type { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { AllowanceNotFound } from "@inventory/usage-domain/Allowance/Allowance.rejection"
import { Closed, Counting, Fresh, dayOf } from "@inventory/usage-domain/Allowance/Allowance.state"
import {
  AllowanceDays,
  AllowanceDaysState,
  ClosedDay,
  DaysToClose,
  DaysToCloseState,
  OpenDay
} from "@inventory/usage-domain/Allowance/AllowanceDays.view"
import { AllowanceToday, AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import { ForgetAllowance } from "@inventory/usage-domain/Allowance/ForgetAllowance.rewrite"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import * as CallTaken from "@inventory/usage-domain/Allowance/events/CallTaken.event"
import * as DayClosed from "@inventory/usage-domain/Allowance/events/DayClosed.event"
import { Usage } from "@inventory/usage-domain/Usage.model"

import { ReadsAnyone, ana, hal, vic } from "./session.ts"

const story = Story.make(Usage, { layer: ReadsAnyone })

const prairie = Allowance.ref(ana.organizationId)
const harbor = Allowance.ref(hal.organizationId)

// Thursday morning, and the same day's last minute: one UTC day.
const morning = "2026-11-26T09:00:00.000Z"
const thursday = dayOf(DateTime.makeUnsafe(morning))
const friday = DateTime.makeUnsafe("2026-11-27")

/** `n` calls by `by` for `purpose`, each accepted and counted against `day`. */
const calls = ({
  by,
  n,
  day,
  purpose
}: {
  readonly by: Actor
  readonly n: number
  readonly day: DateTime.Utc
  readonly purpose: ModelCallPurpose
}) =>
  A.flatten(
    A.makeBy(n, () => [
      Story.when(TakeCall.Command.make({ organizationId: by.organizationId, purpose })),
      Story.then(
        Allowance.ref(by.organizationId),
        CallTaken.Event.make({ organizationId: by.organizationId, day, by: by.memberId, purpose })
      )
    ])
  )

it.effect("a call is taken: it counts one against today and keeps who asked and for what", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.clock(morning),
    Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "Suggest" })),
    Story.then(
      prairie,
      CallTaken.Event.make({ organizationId: ana.organizationId, day: thursday, by: ana.memberId, purpose: "Suggest" })
    ),
    Story.state(prairie, Counting.make({ organizationId: ana.organizationId, day: thursday, taken: 1 })),
    Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: thursday, taken: 1 }))
  )
)

it.effect("forty calls are taken in a day, and the forty-first is refused DayUsedUp and records nothing", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.clock(morning),
    ...calls({ by: ana, n: 40, day: thursday, purpose: "Suggest" }),
    Story.state(prairie, { day: thursday, taken: 40 }),
    // The day's last minute is still the same day.
    Story.clock("2026-11-26T23:59:00.000Z"),
    Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "Suggest" })),
    Story.rejected(TakeCall.DayUsedUp.make({ day: thursday })),
    Story.then(prairie),
    Story.state(prairie, { day: thursday, taken: 40 }),
    Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: thursday, taken: 40 }))
  )
)

it.effect("past midnight UTC the next call names the new day and counts 1, with no command to start the day", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.clock(morning),
    ...calls({ by: ana, n: 40, day: thursday, purpose: "Suggest" }),
    // 09:00 plus fifteen hours is 00:00 on Friday.
    Story.advance("15 hours"),
    // The first call of Friday closes Thursday with its forty before it counts its own.
    Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
    Story.then(
      prairie,
      DayClosed.Event.make({ organizationId: ana.organizationId, day: thursday, calls: 40 }),
      CallTaken.Event.make({ organizationId: ana.organizationId, day: friday, by: ana.memberId, purpose: "View" })
    ),
    Story.state(prairie, { day: friday, taken: 1 }),
    Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: friday, taken: 1 }))
  )
)

it.effect(
  "a second organization takes its own first call while the first's day is used, and the first's is untouched",
  () =>
    story(
      Story.provide(CurrentActor, ana),
      Story.clock(morning),
      ...calls({ by: ana, n: 40, day: thursday, purpose: "Suggest" }),
      Story.provide(CurrentActor, hal),
      ...calls({ by: hal, n: 1, day: thursday, purpose: "View" }),
      Story.state(harbor, Counting.make({ organizationId: hal.organizationId, day: thursday, taken: 1 })),
      Story.state(prairie, Counting.make({ organizationId: ana.organizationId, day: thursday, taken: 40 })),
      Story.view(AllowanceToday, harbor, AllowanceTodayState.make({ day: thursday, taken: 1 })),
      Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: thursday, taken: 40 }))
    )
)

it.effect("an administrator takes the table assistant's and the suggestions' calls for their own organization", () =>
  story(
    Story.provide(CurrentActor, hal),
    Story.clock(morning),
    ...calls({ by: hal, n: 1, day: thursday, purpose: "View" }),
    ...calls({ by: hal, n: 1, day: thursday, purpose: "Suggest" }),
    Story.view(AllowanceToday, harbor, AllowanceTodayState.make({ day: thursday, taken: 2 }))
  )
)

it.effect("a viewer is refused the suggestions' call, and takes the table assistant's", () =>
  story(
    Story.provide(CurrentActor, vic),
    Story.clock(morning),
    Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "Suggest" })),
    Story.rejected(TakeCall.NotPermitted.make({ required: "editor" })),
    Story.then(prairie),
    ...calls({ by: vic, n: 1, day: thursday, purpose: "View" }),
    Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: thursday, taken: 1 }))
  )
)

it.effect("a member of another organization is refused a call from this one, and nothing is counted", () =>
  story(
    Story.provide(CurrentActor, hal),
    Story.clock(morning),
    Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
    Story.rejected(AllowanceNotFound.make({})),
    Story.then(prairie),
    Story.state(prairie, Fresh.make({})),
    Story.view(AllowanceToday, prairie, Story.none)
  )
)

it.effect(
  "a viewer of another organization asking for the suggestions' call is told the role first, as the catalog asks",
  () =>
    story(
      Story.provide(
        CurrentActor,
        Actor.make({ organizationId: hal.organizationId, memberId: MemberId.make("wes"), role: "viewer" })
      ),
      Story.clock(morning),
      Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "Suggest" })),
      Story.rejected(TakeCall.NotPermitted.make({ required: "editor" })),
      Story.then(prairie),
      Story.state(prairie, Fresh.make({})),
      Story.view(AllowanceToday, prairie, Story.none)
    )
)

it("reopens a closed day with one more call when the recorded call names that same day", () => {
  const { organizationId, memberId } = ana
  const previous = Closed.make({ organizationId, day: thursday, taken: dailyModelCalls - 1 })
  const call = CallTaken.Event.make({ organizationId, day: thursday, by: memberId, purpose: "View" })
  expect(CallTaken.evolve(previous, call)).toEqual(
    Counting.make({ organizationId, day: thursday, taken: dailyModelCalls })
  )
})

it("replays the first call of a new day even when no closing event precedes it", () => {
  const { organizationId, memberId } = ana
  const previous = Counting.make({ organizationId, day: thursday, taken: dailyModelCalls })
  const call = CallTaken.Event.make({ organizationId, day: friday, by: memberId, purpose: "View" })
  expect(CallTaken.evolve(previous, call)).toEqual(Counting.make({ organizationId, day: friday, taken: 1 }))
})

it.effect("a call stored for the model check still counts against its day", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.clock(morning),
    Story.given(
      prairie,
      CallTaken.Event.make({ organizationId: ana.organizationId, day: thursday, by: ana.memberId, purpose: "Check" })
    ),
    ...calls({ by: ana, n: 1, day: thursday, purpose: "View" }),
    Story.state(prairie, Counting.make({ organizationId: ana.organizationId, day: thursday, taken: 2 })),
    Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: thursday, taken: 2 }))
  )
)

it.effect("a full day still checks the role and organization before its quota", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.clock(morning),
    ...calls({ by: ana, n: dailyModelCalls, day: thursday, purpose: "View" }),
    Story.provide(CurrentActor, vic),
    Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "Suggest" })),
    Story.rejected(TakeCall.NotPermitted.make({ required: "editor" })),
    Story.provide(CurrentActor, hal),
    Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
    Story.rejected(AllowanceNotFound.make({})),
    Story.then(prairie),
    Story.state(prairie, { day: thursday, taken: dailyModelCalls }),
    Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: thursday, taken: dailyModelCalls }))
  )
)

it.effect(
  "a clock behind the stored day uses that day's remaining calls and names it on refusal",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    TakeCall.DayUsedUp | TakeCall.NotPermitted | AllowanceNotFound
  > {
    const command = TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })
    const attempt = Effect.fnUntraced(function* (
      taken: number
    ): Effect.fn.Return<
      ReadonlyArray<DayClosed.Event | CallTaken.Event>,
      TakeCall.DayUsedUp | TakeCall.NotPermitted | AllowanceNotFound
    > {
      return yield* TakeCall.decide(
        Counting.make({ organizationId: ana.organizationId, day: friday, taken }),
        command,
        {
          now: DateTime.makeUnsafe(morning)
        }
      ).pipe(Effect.provideService(CurrentActor, ana))
    })

    const accepted = yield* attempt(dailyModelCalls - 1)
    expect(accepted).toEqual([
      CallTaken.Event.make({ organizationId: ana.organizationId, day: friday, by: ana.memberId, purpose: "View" })
    ])
    const refused = yield* Effect.result(attempt(dailyModelCalls))
    assertFailure(refused, TakeCall.DayUsedUp.make({ day: friday }))
  })
)

it.effect(
  "replays legacy epoch-day JSON and preserves the wire for the next count",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | StoryFailure> {
    const old = yield* CallTaken.Event.FromJson.decodeEffect(
      '{"_tag":"CallTaken","organizationId":"org_prairie","day":-1,"by":"ana","purpose":"view"}'
    )
    expect(DateTime.formatIso(old.day)).toBe("1969-12-31T00:00:00.000Z")
    expect(old.purpose).toBe("View")
    const encoded = yield* CallTaken.Event.encodeEffect(old)
    expect(encoded.day).toBe(-1)
    const midnight = DateTime.makeUnsafe("1970-01-01")
    yield* story(
      Story.clock("1969-12-31T23:59:59.999Z"),
      Story.provide(CurrentActor, ana),
      Story.given(prairie, old),
      Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
      Story.then(prairie, old),
      Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: old.day, taken: 2 })),
      Story.clock("1970-01-01T00:00:00.000Z"),
      Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
      Story.then(
        prairie,
        DayClosed.Event.make({ organizationId: old.organizationId, day: old.day, calls: 2 }),
        CallTaken.Event.make({ ...old, day: midnight })
      ),
      Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: midnight, taken: 1 }))
    )
  })
)

it.effect("forgetting Prairie clears its open and closed days and leaves Harbor in the daily job", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.clock(morning),
    ...calls({ by: ana, n: 2, day: thursday, purpose: "View" }),
    Story.clock("2026-11-27T09:00:00.000Z"),
    Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
    Story.then(
      prairie,
      DayClosed.Event.make({ organizationId: ana.organizationId, day: thursday, calls: 2 }),
      CallTaken.Event.make({ organizationId: ana.organizationId, day: friday, by: ana.memberId, purpose: "View" })
    ),
    Story.view(
      AllowanceDays,
      prairie,
      AllowanceDaysState.make({ days: [ClosedDay.make({ day: thursday, calls: 2 })] })
    ),
    Story.view(AllowanceToday, prairie, AllowanceTodayState.make({ day: friday, taken: 1 })),
    Story.provide(CurrentActor, hal),
    ...calls({ by: hal, n: 2, day: friday, purpose: "View" }),
    Story.view(
      DaysToClose,
      "All",
      DaysToCloseState.make({
        open: [
          OpenDay.make({ organizationId: ana.organizationId, day: friday }),
          OpenDay.make({ organizationId: hal.organizationId, day: friday })
        ]
      })
    ),
    Story.rewrite(prairie, ForgetAllowance.make({})),
    Story.state(prairie, Fresh.make({})),
    Story.view(AllowanceDays, prairie, Story.none),
    Story.view(AllowanceToday, prairie, Story.none),
    Story.state(harbor, Counting.make({ organizationId: hal.organizationId, day: friday, taken: 2 })),
    Story.view(AllowanceToday, harbor, AllowanceTodayState.make({ day: friday, taken: 2 })),
    Story.view(
      DaysToClose,
      "All",
      DaysToCloseState.make({ open: [OpenDay.make({ organizationId: hal.organizationId, day: friday })] })
    )
  )
)
