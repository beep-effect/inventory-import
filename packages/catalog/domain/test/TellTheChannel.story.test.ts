/**
 * An import whose items are written and its take-back each send one notice with the member's name and final counts.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"
import { Story } from "@alchemy.run/domain/Story"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import {
  ImportNoticeRecipient,
  ImportNoticeRecipientState
} from "@inventory/catalog-domain/Import/ImportNoticeRecipient.view"
import { TeamChannel, TeamChannelUnavailable } from "@inventory/catalog-domain/Import/TeamChannel.external"
import type { TeamChannelSettingShape } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { TeamChannelSetting } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsTakenBack from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { ItemWriteSkip } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator, noVerdict } from "@inventory/kernel/SessionLookup"

import { TellTheChannel, TellTheChannelLive } from "../src/Import/TellTheChannel.policy.ts"
import {
  TellTheChannelWhenWritten,
  TellTheChannelWhenWrittenLive
} from "../src/Import/TellTheChannelWhenWritten.policy.ts"
import { RowKey } from "../src/values/RowKey.id.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { runWithRetries } from "./policyRun.ts"

class ChannelStory extends Domain.Model("ChannelStory", {
  aggregates: [Import],
  views: [ImportNoticeRecipient],
  policies: [TellTheChannel, TellTheChannelWhenWritten]
}) {}

// The subscription a delivery queued before the change was made under. It has the served policy's name, so the
// served handler takes its deliveries.
class PressSubscriber extends Domain.Policy("TellTheChannel", {
  from: Import,
  on: [ImportConfirmed.Event, ImportTakenBack.Event]
}) {}
class QueuedPress extends Domain.Model("QueuedPress", { aggregates: [Import], policies: [PressSubscriber] }) {}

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

const services = Layer.merge(memberRecord, channelSet)
const takenBackLive = TellTheChannelLive.pipe(Layer.provide(services))
const writtenLive = TellTheChannelWhenWrittenLive.pipe(Layer.provide(services))
const story = Story.make(ChannelStory, { layer: Layer.merge(takenBackLive, writtenLive), stub: [TeamChannel] })
const staged = ImportStaged.Event.make({
  organizationId,
  fileName: "supplier-prices.csv",
  rows: 151,
  columns: columnsByHeading,
  by: "ana"
})
const counts = { created: 146, updated: 3, already: 0, notImported: 2 }
const written = { plan: "confirm-channel", created: 146, updated: 3, skipped: [] }
// One new item was already there and one replacement had changed since, as in the mail policy's story.
const writtenShort = {
  plan: written.plan,
  created: 145,
  updated: 2,
  skipped: [
    ItemWriteSkip.make({ row: RowKey.make("row-2"), why: "AlreadyThere" }),
    ItemWriteSkip.make({ row: RowKey.make("row-3"), why: "ChangedSince" })
  ]
}

const pressed = [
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
  Story.then(life, ImportConfirmed.Event.make({ change: 1, plan: written.plan, by: "ana", ...counts }))
] as const
const itemsIn = (totals: typeof written | typeof writtenShort) =>
  [
    Story.when(MarkItemsWritten.Command.make({ importId, ...totals })),
    Story.then(life, ItemsWritten.Event.make(totals))
  ] as const
const posted = Story.succeed(TeamChannel.post, { posted: "Posted" })
const plannedText = "Ana Ruiz imported 149 items: 3 changed, 2 left out."
const writtenKey = `ImportNoticeRecipient/${importId}/1`
const shortNotice = Story.call(TeamChannel.post, {
  organizationId,
  text: "Ana Ruiz imported 147 items: 2 changed, 3 left out.",
  key: writtenKey
})
const plannedNotice = Story.call(TeamChannel.post, { organizationId, text: plannedText, key: writtenKey })
const reversed = { removed: 146, restored: 3, kept: 0, keptReplaced: 0 }
const takenBack = [
  Story.when(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 })),
  Story.then(life, ImportTakenBack.Event.make({ change: 2, ...reversed, by: "ana", since: 0 }))
] as const
const takenBackNotice = Story.call(TeamChannel.post, {
  organizationId,
  text: "Ana Ruiz took back an import of 149 items.",
  key: `Import/${importId}/4`
})

it.effect("posts nothing at the press, before the items are written", () => story(...pressed))

it.effect(
  "posts the exact notice once the items are written and again for the take-back, each under its own event's key",
  () => story(...pressed, ...itemsIn(written), plannedNotice, posted, ...takenBack, takenBackNotice, posted)
)

type Completion = TriggerOf<typeof TellTheChannelWhenWritten>

/** Hold the completion's delivery and hand it to the served policy only once the take-back's notice went out. */
const completionAfterTakeBack = (held: Deferred.Deferred<Completion>) =>
  Layer.merge(
    TellTheChannelWhenWritten.toLayer(
      Effect.succeed((completion: Completion) => held.pipe(Deferred.succeed(completion), Effect.asVoid))
    ),
    TellTheChannel.toLayer(
      Effect.gen(function* () {
        const tellTakenBack = yield* TellTheChannel
        const tellWritten = yield* TellTheChannelWhenWritten
        return (takeBack: TriggerOf<typeof TellTheChannel>) =>
          tellTakenBack(takeBack).pipe(Effect.andThen(Deferred.await(held)), Effect.flatMap(tellWritten))
      })
    ).pipe(Layer.provide(Layer.merge(takenBackLive, writtenLive)))
  )

it.effect(
  "a completion delivered after its take-back's notice posts nothing, and the take-back is told on its own",
  () =>
    Effect.flatMap(Deferred.make<Completion>(), (held) =>
      Story.make(ChannelStory, { layer: completionAfterTakeBack(held), stub: [TeamChannel] })(
        ...pressed,
        ...itemsIn(written),
        ...takenBack,
        takenBackNotice,
        posted
      )
    )
)

it.effect("an import confirmed again after a take-back gets its own notice", () => {
  const again = { created: 2, updated: 0, already: 0, notImported: 149 }
  const plan = "confirm-channel-again"
  const walk = { takeBack: 2, ...reversed, keptRows: [] }
  const writtenAgain = { plan, created: 2, updated: 0, skipped: [] }
  return story(
    ...pressed,
    ...itemsIn(written),
    plannedNotice,
    posted,
    ...takenBack,
    takenBackNotice,
    posted,
    Story.when(MarkItemsTakenBack.Command.make({ importId, ...walk })),
    Story.then(life, ItemsTakenBack.Event.make({ by: "ana", ...walk })),
    Story.when(ReopenImport.Command.make({ importId, seen: 2 })),
    Story.then(life, ImportReopened.Event.make({ change: 3, by: "ana" })),
    Story.when(
      ConfirmImport.Command.make({
        importId,
        planId: plan,
        seen: 3,
        planAt: 3,
        shown: "again",
        plan: "again",
        ...again
      })
    ),
    Story.then(life, ImportConfirmed.Event.make({ change: 4, plan, by: "ana", ...again })),
    Story.when(MarkItemsWritten.Command.make({ importId, ...writtenAgain })),
    Story.then(life, ItemsWritten.Event.make(writtenAgain)),
    Story.call(TeamChannel.post, {
      organizationId,
      text: "Ana Ruiz imported 2 items: 0 changed, 149 left out.",
      key: `ImportNoticeRecipient/${importId}/3`
    }),
    posted
  )
})

it.effect("posts the mail's final counts when rows changed after the press", () =>
  story(...pressed, ...itemsIn(writtenShort), shortNotice, posted)
)

it.effect("redelivering the very same trigger gives the channel the same key", () => {
  const twice = TellTheChannelWhenWritten.toLayer(
    Effect.map(
      TellTheChannelWhenWritten,
      (handle) => (trigger) => handle(trigger).pipe(Effect.andThen(handle(trigger)))
    )
  ).pipe(Layer.provide(writtenLive))
  return Story.make(ChannelStory, { layer: Layer.merge(takenBackLive, twice), stub: [TeamChannel] })(
    ...pressed,
    ...itemsIn(writtenShort),
    shortNotice,
    posted,
    shortNotice,
    posted
  )
})

/** Serve the policy the state the view stored for this press, with or without the change the view records now. */
const storyFoldedAs = (recorded: { readonly change?: number }) => {
  const state = O.getOrThrow(
    S.decodeOption(ImportNoticeRecipientState)({
      organizationId,
      confirmation: { ...recorded, plan: written.plan, by: "ana", ...counts },
      standing: [],
      correction: null
    })
  )
  const folded = TellTheChannelWhenWritten.toLayer(
    Effect.map(TellTheChannelWhenWritten, (handle) => (trigger) => handle(Struct.assign(trigger, { state })))
  ).pipe(Layer.provide(writtenLive))
  return Story.make(ChannelStory, { layer: Layer.merge(takenBackLive, folded), stub: [TeamChannel] })
}

it.effect("posts nothing for items written after a press whose notice went out at the press", () =>
  storyFoldedAs({})(...pressed, ...itemsIn(writtenShort))
)

it.effect("posts for the same stored press once it records its change", () =>
  storyFoldedAs({ change: 1 })(...pressed, ...itemsIn(writtenShort), shortNotice, posted)
)

it.effect("a press queued before the change is still told once, with the counts it was queued with", () =>
  Story.make(QueuedPress, { layer: takenBackLive, stub: [TeamChannel] })(
    ...pressed,
    Story.call(TeamChannel.post, { organizationId, text: plannedText, key: `Import/${importId}/2` }),
    posted,
    ...itemsIn(writtenShort)
  )
)

it.effect(
  "a refused notice leaves the written import for platform redelivery without a second channel call",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const failure = yield* story(
      ...pressed,
      ...itemsIn(writtenShort),
      shortNotice,
      Story.fail(TeamChannel.post, TeamChannelUnavailable.make({})),
      Story.then(life)
    ).pipe(runWithRetries, Effect.flip, Effect.orDie)
    expect(failure.reason).toContain("the team channel did not take the notice")
    expect(failure.events[`Import/${importId}`]).toEqual(["ImportStaged", "ImportConfirmed", "ItemsWritten"])
  })
)

it.effect(
  "a refused take-back notice leaves the take-back for platform redelivery without a second channel call",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const failure = yield* story(
      ...pressed,
      ...itemsIn(written),
      plannedNotice,
      posted,
      ...takenBack,
      takenBackNotice,
      Story.fail(TeamChannel.post, TeamChannelUnavailable.make({})),
      Story.then(life)
    ).pipe(runWithRetries, Effect.flip, Effect.orDie)
    expect(failure.reason).toContain("the team channel did not take the notice")
    expect(failure.events[`Import/${importId}`]).toEqual([
      "ImportStaged",
      "ImportConfirmed",
      "ItemsWritten",
      "ImportTakenBack"
    ])
  })
)
