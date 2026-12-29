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
import { Import } from "./Import.aggregate.ts"
import * as ImportState from "./Import.state.ts"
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
 * Each run first reads the import as it is now, and posts nothing for a confirmation that has since been taken back.
 * A plan confirmed after the take-back has a later change number and gets its own notice. An import removed before the
 * notice went out gets none either, also when its confirmation wrote nothing and was never taken back.
 *
 * **Gotchas**
 *
 * The take-back's notice is another policy's, and the two run in no set order. A take-back committed after the read
 * can still be told first while this notice is on its way to the channel.
 *
 * A confirmation without a change number was recorded while the channel was still told at the press. Its notice has
 * gone out or is queued, so its completion posts nothing.
 *
 * @see {@link TellTheChannelWhenWritten} for the event that triggers a notice
 * @category layers
 */
export const TellTheChannelWhenWrittenLive = TellTheChannelWhenWritten.toLayer(
  Effect.gen(function* () {
    const imports = yield* Import
    const post = yield* channelNotice
    return Effect.fn("TellTheChannelWhenWritten.post")(function* ({
      source,
      state,
      event,
      envelope
    }: TriggerOf<typeof TellTheChannelWhenWritten>): Effect.fn.Return<void, never, RuntimeContext> {
      const due = O.filter(writtenNotice({ state, event }), ({ pressed }) => O.isSome(pressed.change))
      if (O.isNone(due)) return
      const { organizationId, pressed, notice } = due.value
      // The delivery holds the state at the completion, which a later take-back does not change.
      const current = yield* imports.get(source)
      // Removed since: nothing it wrote is in force, so there is nothing left to tell the channel.
      if (ImportState.guards.Unstaged(current) || ImportState.guards.Removed(current)) return
      if (O.exists(pressed.change, (change) => current.tookBackAt > change)) return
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
