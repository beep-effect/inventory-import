/**
 * Tell the team channel that an import is in, once its items are written.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { teamChannelWords } from "../Words.rules.ts"
import { channelNotice } from "../internal/channelNotice.ts"
import { $I } from "../internal/identity.ts"
import { ImportNoticeRecipient } from "./ImportNoticeRecipient.view.ts"
import { writtenNotice } from "./WrittenNotice.rules.ts"
import * as ItemsWritten from "./events/ItemsWritten.event.ts"

/**
 * Notify the team channel of a confirmed import once its items are written
 *
 * **Details**
 *
 * The channel gets the final counts that the confirmer's mail gives. Nothing is posted at the press, when only the
 * planned counts are known.
 *
 * decision: 2026-12-25-the-team-channel-is-told-when-the-items-are-written
 *
 * @see {@link writtenNotice} for the final counts, shared with the mail
 * @category models
 */
export class TellTheChannelWhenWritten extends Domain.Policy(
  "TellTheChannelWhenWritten",
  { from: ImportNoticeRecipient, on: [ItemsWritten.Event] },
  $I.named("TellTheChannelWhenWritten", {
    description: "Notify the team channel of a confirmed import once its items are written"
  })
) {}

/**
 * Send the final counts using the completion's stream and sequence as the delivery key.
 *
 * **Details**
 *
 * A notice is skipped when the organization has no team channel or the confirmer's name is unavailable. A failed
 * delivery surfaces to the platform, which can redeliver the event under the same key.
 *
 * **Gotchas**
 *
 * A confirmation without a change number was recorded while the channel was still told at the press. Its notice has
 * gone out or is queued, so its completion posts nothing.
 *
 * @see {@link TellTheChannelWhenWritten} for the event that triggers a notice
 * @category layers
 */
export const TellTheChannelWhenWrittenLive = TellTheChannelWhenWritten.toLayer(
  Effect.gen(function* () {
    const post = yield* channelNotice
    return Effect.fn("TellTheChannelWhenWritten.post")(function* ({
      state,
      event,
      envelope
    }: TriggerOf<typeof TellTheChannelWhenWritten>): Effect.fn.Return<void, never, RuntimeContext> {
      const due = O.filter(writtenNotice({ state, event }), ({ pressed }) => O.isSome(pressed.change))
      if (O.isNone(due)) return
      const { organizationId, pressed, notice } = due.value
      yield* post({
        organizationId,
        by: pressed.by,
        key: `${envelope.stream}/${envelope.seq}`,
        textFrom: (name) =>
          teamChannelWords.confirmed({
            name,
            created: notice.created,
            updated: notice.updated,
            notImported: notice.notImported
          })
      })
    })
  })
)
