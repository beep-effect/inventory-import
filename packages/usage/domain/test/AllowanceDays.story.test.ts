/**
 * The closing of a day of model calls as stories on the model in memory, with the story's clock set: past midnight
 * UTC `CloseDay` records the day's count once and a second `CloseDay` records nothing; a `CloseDay` for a day still
 * running records nothing; the first call of a later day, arriving before any `CloseDay`, closes the day before it
 * once and counts 1; and `AllowanceDays` reads the same total while `DaysToClose` lists only the days still open. The
 * one thing not to break: a story fails on an event no `then` names, so a closing that records nothing is shown to.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"

import { Story } from "@alchemy.run/domain/Story"

import { MemberId } from "@inventory/kernel/Ids"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import {
  AllowanceDays,
  AllowanceDaysState,
  ClosedDay,
  DaysToClose,
  DaysToCloseState,
  OpenDay
} from "@inventory/usage-domain/Allowance/AllowanceDays.view"
import * as CloseDay from "@inventory/usage-domain/Allowance/commands/CloseDay.command"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import * as CallTaken from "@inventory/usage-domain/Allowance/events/CallTaken.event"
import * as DayClosed from "@inventory/usage-domain/Allowance/events/DayClosed.event"
import { Usage } from "@inventory/usage-domain/Usage.model"

import { AllowanceTodayAnyone, ana } from "./session.ts"

const story = Story.make(Usage, { layer: AllowanceTodayAnyone })

const prairie = Allowance.ref(ana.organizationId)

const thursday = DateTime.makeUnsafe("2026-11-26")
const friday = DateTime.makeUnsafe("2026-11-27")

/** The Worker's cron, acting in the organization it closes, as `closeEndedDays` names it. */
const cron = Actor.make({
  organizationId: ana.organizationId,
  memberId: MemberId.make("usage-day-close"),
  role: "viewer"
})

/** Three calls by Ana on Thursday morning, each counted against Thursday. */
const threeOnThursday = [
  Story.provide(CurrentActor, ana),
  Story.clock("2026-11-26T09:00:00.000Z"),
  ...A.flatten(
    A.makeBy(3, () => [
      Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
      Story.then(
        prairie,
        CallTaken.Event.make({ organizationId: ana.organizationId, day: thursday, by: ana.memberId, purpose: "View" })
      )
    ])
  )
]

const closeThursday = Story.when(CloseDay.Command.make({ organizationId: ana.organizationId, day: thursday }))

it.effect("past midnight UTC CloseDay records the day's count once, and a second CloseDay records nothing", () =>
  story(
    ...threeOnThursday,
    Story.view(
      DaysToClose,
      "All",
      DaysToCloseState.make({ open: [OpenDay.make({ organizationId: ana.organizationId, day: thursday })] })
    ),
    Story.clock("2026-11-27T00:05:00.000Z"),
    Story.provide(CurrentActor, cron),
    closeThursday,
    Story.then(prairie, DayClosed.Event.make({ organizationId: ana.organizationId, day: thursday, calls: 3 })),
    Story.state(prairie, { status: "Closed", day: thursday, taken: 3 }),
    closeThursday,
    Story.then(prairie),
    Story.view(
      AllowanceDays,
      prairie,
      AllowanceDaysState.make({ days: [ClosedDay.make({ day: thursday, calls: 3 })] })
    ),
    Story.view(DaysToClose, "All", DaysToCloseState.make({ open: [] }))
  )
)

it.effect("a CloseDay for a day still running records nothing, and the day counts on", () =>
  story(
    ...threeOnThursday,
    Story.clock("2026-11-26T23:59:00.000Z"),
    Story.provide(CurrentActor, cron),
    closeThursday,
    Story.then(prairie),
    Story.state(prairie, { status: "Counting", day: thursday, taken: 3 })
  )
)

it.effect(
  "the first call of a later day, before any CloseDay, closes the day before it once and counts 1, and a late CloseDay records nothing",
  () =>
    story(
      ...threeOnThursday,
      Story.clock("2026-11-27T00:01:00.000Z"),
      Story.when(TakeCall.Command.make({ organizationId: ana.organizationId, purpose: "View" })),
      Story.then(
        prairie,
        DayClosed.Event.make({ organizationId: ana.organizationId, day: thursday, calls: 3 }),
        CallTaken.Event.make({ organizationId: ana.organizationId, day: friday, by: ana.memberId, purpose: "View" })
      ),
      Story.state(prairie, { status: "Counting", day: friday, taken: 1 }),
      Story.provide(CurrentActor, cron),
      closeThursday,
      Story.then(prairie),
      Story.view(
        AllowanceDays,
        prairie,
        AllowanceDaysState.make({ days: [ClosedDay.make({ day: thursday, calls: 3 })] })
      ),
      Story.view(
        DaysToClose,
        "All",
        DaysToCloseState.make({ open: [OpenDay.make({ organizationId: ana.organizationId, day: friday })] })
      )
    )
)

it.effect("a CloseDay for an allowance with no call yet records nothing", () =>
  story(
    Story.provide(CurrentActor, cron),
    Story.clock("2026-11-27T00:05:00.000Z"),
    closeThursday,
    Story.then(prairie),
    Story.view(AllowanceDays, prairie, Story.none)
  )
)
