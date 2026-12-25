/**
 * Tell the team channel when an import is taken back.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { teamChannelWords } from "../Words.rules.ts"
import { channelNotice } from "../internal/channelNotice.ts"
import { $I } from "../internal/identity.ts"
import { Import } from "./Import.aggregate.ts"
import * as ImportState from "./Import.state.ts"
import * as ImportConfirmed from "./events/ImportConfirmed.event.ts"
import * as ImportTakenBack from "./events/ImportTakenBack.event.ts"

/**
 * Notify the team channel of a committed take-back
 *
 * **Details**
 *
 * The caller's session is unnecessary. The event identifies the member and gives the counts for the notice.
 *
 * decision: 2026-12-25-the-team-channel-is-told-when-the-items-are-written
 *
 * @see {@link ImportTakenBack.Event} for the counts of a take-back
 * @category models
 */
export class TellTheChannel extends Domain.Policy(
  "TellTheChannel",
  { from: Import, on: [ImportTakenBack.Event] },
  $I.named("TellTheChannel", { description: "Notify the team channel of a committed take-back" })
) {}

const textOf = ({
  event,
  name
}: {
  readonly event: TriggerOf<typeof TellTheChannel>["event"]
  readonly name: string
}): string => {
  // This policy once subscribed to the press too, and a delivery queued then still arrives here. Its notice is the
  // only one that import gets, so it goes out with the planned counts it was queued with.
  const delivered: unknown = event
  return ImportConfirmed.Event.is(delivered)
    ? teamChannelWords.confirmed({
        name,
        created: delivered.created,
        updated: delivered.updated,
        notImported: delivered.notImported
      })
    : teamChannelWords.takenBack({
        name,
        items: event.removed + event.restored + event.kept + event.keptReplaced
      })
}

/**
 * Send the notice using the committed event's stream and sequence as its delivery key.
 *
 * **Details**
 *
 * A notice is skipped when the organization has no team channel or the member's name is unavailable.
 * The Discord client handles transport retries. If lookup or delivery still fails, the platform can redeliver
 * the event under the same key.
 *
 * @see {@link TellTheChannel} for the event that triggers a notice
 * @category layers
 */
export const TellTheChannelLive = TellTheChannel.toLayer(
  Effect.gen(function* () {
    const imports = yield* Import
    const post = yield* channelNotice
    return Effect.fn("TellTheChannel.post")(function* ({
      source,
      event,
      envelope
    }: TriggerOf<typeof TellTheChannel>): Effect.fn.Return<void, never, RuntimeContext> {
      const state = yield* imports.get(source)
      if (ImportState.guards.Unstaged(state)) return
      yield* post({
        organizationId: state.organizationId,
        by: event.by,
        key: `${envelope.stream}/${envelope.seq}`,
        textFrom: (name) => textOf({ event, name })
      })
    })
  })
)
