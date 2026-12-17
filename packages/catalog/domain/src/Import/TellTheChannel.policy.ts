/**
 * Tell the team channel when an import is confirmed or taken back.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { storageInBackground } from "@inventory/kernel/Storage"

import { teamChannelWords } from "../Words.rules.ts"
import { $I } from "../internal/identity.ts"
import { memberNow } from "../internal/memberNow.ts"
import { Import } from "./Import.aggregate.ts"
import * as ImportState from "./Import.state.ts"
import { TeamChannel } from "./TeamChannel.external.ts"
import { TeamChannelSetting } from "./TeamChannelSetting.port.ts"
import * as ImportConfirmed from "./events/ImportConfirmed.event.ts"
import * as ImportTakenBack from "./events/ImportTakenBack.event.ts"

/**
 * Notify the team channel of a committed confirm or take-back
 *
 * **Details**
 *
 * The caller's session is unnecessary. The event identifies the member and gives the counts for the notice.
 *
 * @see {@link TeamChannel} for delivery to the organization's channel
 * @category models
 */
export class TellTheChannel extends Domain.Policy(
  "TellTheChannel",
  { from: Import, on: [ImportConfirmed.Event, ImportTakenBack.Event] },
  $I.named("TellTheChannel", { description: "Notify the team channel of a committed confirm or take-back" })
) {}

/**
 * Send the notice using the committed event's stream and sequence as its delivery key.
 *
 * **Details**
 *
 * A notice is skipped when the organization has no team channel or the member's name is unavailable. A temporary lookup or delivery failure can be retried.
 *
 * @see {@link TellTheChannel} for the events that trigger a notice
 * @category layers
 */
export const TellTheChannelLive = TellTheChannel.toLayer(
  Effect.gen(function* () {
    const imports = yield* Import
    const sessions = yield* SessionLookup
    const channel = yield* TeamChannel
    const settings = yield* TeamChannelSetting
    return Effect.fn("TellTheChannel.post")(function* ({
      source,
      event,
      envelope
    }: TriggerOf<typeof TellTheChannel>): Effect.fn.Return<void, never, RuntimeContext> {
      const state = yield* imports.get(source)
      if (ImportState.guards.Unstaged(state)) return

      const organizationId = OrganizationId.decodeOption(state.organizationId)
      if (O.isNone(organizationId)) return
      const destination = yield* settings.channelOf(organizationId.value).pipe(storageInBackground)
      if (O.isNone(destination)) return
      const member = yield* memberNow(sessions, { id: event.by, organizationId: organizationId.value }).pipe(
        storageInBackground
      )
      if (O.isNone(member)) return

      const { name } = member.value
      const text = ImportConfirmed.Event.is(event)
        ? teamChannelWords.confirmed({
            name,
            created: event.created,
            updated: event.updated,
            notImported: event.notImported
          })
        : teamChannelWords.takenBack({
            name,
            items: event.removed + event.restored + event.kept + event.keptReplaced
          })
      yield* channel
        .post({ organizationId: organizationId.value, text, key: `${envelope.stream}/${envelope.seq}` })
        .pipe(
          // The policy has no failure channel: a notice the channel refused is retried on the schedule below, then
          // redelivered by the platform.
          Effect.catchTag("TeamChannelUnavailable", () =>
            Effect.die(Invariant.make({ message: "the team channel did not take the notice" }))
          )
        )
    })
  }),
  { retry: Schedule.max([Schedule.exponential("200 millis"), Schedule.recurs(3)]) }
)
