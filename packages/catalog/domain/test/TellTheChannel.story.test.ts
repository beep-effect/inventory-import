/**
 * A confirmed import and its take-back each send one notice with the member's name and event counts.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { TeamChannel, TeamChannelUnavailable } from "@inventory/catalog-domain/Import/TeamChannel.external"
import type { TeamChannelSettingShape } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { TeamChannelSetting } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator, noVerdict } from "@inventory/kernel/SessionLookup"

import { TellTheChannel, TellTheChannelLive } from "../src/Import/TellTheChannel.policy.ts"
import { columnsByHeading } from "./columnTexts.ts"

class ChannelStory extends Domain.Model("ChannelStory", {
  aggregates: [Import],
  policies: [TellTheChannel]
}) {}

const organizationId = OrganizationId.make("org_prairie")
const importId = ImportId.make("00000000-0000-4000-8000-000000000046")
const life = Import.ref(importId)
const ana = Actor.make({ organizationId, memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
const memberRecord = Layer.sync(SessionLookup, () => {
  const memberNow: SessionLookupShape["memberNow"] = (scope) =>
    Effect.succeed(Member.makeOption({ ...scope, name: "Ana Ruiz", role: "editor", organizationName: "Prairie" }))
  const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
  const operatorOf: SessionLookupShape["operatorOf"] = noOperator
  return SessionLookup.of({ memberNow, verdictOf, operatorOf })
})

const channelSet = Layer.sync(TeamChannelSetting, () => {
  const channelOf: TeamChannelSettingShape["channelOf"] = () => Effect.succeedSome("123456789012345678")
  return TeamChannelSetting.of({ channelOf })
})

const story = Story.make(ChannelStory, {
  layer: TellTheChannelLive.pipe(Layer.provide(Layer.merge(memberRecord, channelSet))),
  stub: [TeamChannel]
})
const staged = ImportStaged.Event.make({
  organizationId,
  fileName: "supplier-prices.csv",
  rows: 151,
  columns: columnsByHeading,
  by: "ana"
})
const counts = { created: 146, updated: 3, already: 0, notImported: 2 }
const written = { plan: "confirm-channel", created: 146, updated: 3, skipped: [] }

const confirmNotice = [
  Story.given(life, staged),
  Story.provide(CurrentActor, ana),
  Story.when(
    ConfirmImport.Command.make({
      importId,
      planId: written.plan,
      seen: 0,
      planAt: 0,
      shown: "reviewed",
      plan: "reviewed",
      ...counts
    })
  ),
  Story.then(life, ImportConfirmed.Event.make({ change: 1, plan: written.plan, by: "ana", ...counts })),
  Story.call(TeamChannel.post, {
    organizationId,
    text: "Ana Ruiz imported 149 items: 3 changed, 2 left out.",
    key: `Import/${importId}/2`
  })
] as const

it.effect(
  "posts the exact notice for each event under a distinct key",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    yield* story(
      ...confirmNotice,
      Story.succeed(TeamChannel.post, { posted: "Posted" }),
      Story.when(MarkItemsWritten.Command.make({ importId, ...written })),
      Story.then(life, ItemsWritten.Event.make(written)),
      Story.when(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 })),
      Story.then(
        life,
        ImportTakenBack.Event.make({
          change: 2,
          removed: 146,
          restored: 3,
          kept: 0,
          keptReplaced: 0,
          by: "ana",
          since: 0
        })
      ),
      Story.call(TeamChannel.post, {
        organizationId,
        text: "Ana Ruiz took back an import of 149 items.",
        key: `Import/${importId}/4`
      }),
      Story.succeed(TeamChannel.post, { posted: "Posted" })
    )
  })
)

it.effect(
  "a refused notice leaves the confirmed import for platform redelivery without a second channel call",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const failure = yield* story(
      ...confirmNotice,
      Story.fail(TeamChannel.post, TeamChannelUnavailable.make({})),
      Story.then(life)
    ).pipe(Effect.raceFirst(Effect.forever(TestClock.adjust("1 second"))), Effect.flip, Effect.orDie)
    expect(failure.reason).toContain("the team channel did not take the notice")
    expect(failure.events[`Import/${importId}`]).toEqual(["ImportStaged", "ImportConfirmed"])
  })
)
