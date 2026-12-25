/**
 * Post one notice about an import to its organization's team channel, for the policies that tell the channel.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { RuntimeContext } from "alchemy/RuntimeContext"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { storageInBackground } from "@inventory/kernel/Storage"

import { TeamChannel } from "../Import/TeamChannel.external.ts"
import { TeamChannelSetting } from "../Import/TeamChannelSetting.port.ts"
import { memberNow } from "./memberNow.ts"

/**
 * Read the channel's services at layer construction and give the function that posts one notice.
 *
 * **Details**
 *
 * A notice is skipped when the organization has no team channel or the member's name is unavailable. The channel's
 * client handles transport retries. A delivery that still fails surfaces to the host, which can redeliver the event.
 *
 * @category programs
 */
export const channelNotice = Effect.gen(function* () {
  const sessions = yield* SessionLookup
  const channel = yield* TeamChannel
  const settings = yield* TeamChannelSetting
  return Effect.fnUntraced(function* (notice: {
    readonly organizationId: string
    readonly by: string
    readonly key: string
    readonly textFrom: (name: string) => string
  }): Effect.fn.Return<void, never, RuntimeContext> {
    const decoded = OrganizationId.decodeOption(notice.organizationId)
    if (O.isNone(decoded)) return
    const organizationId = decoded.value
    const destination = yield* settings.channelOf(organizationId).pipe(storageInBackground)
    if (O.isNone(destination)) return
    const member = yield* memberNow(sessions, { id: notice.by, organizationId }).pipe(storageInBackground)
    if (O.isNone(member)) return
    yield* channel.post({ organizationId, text: notice.textFrom(member.value.name), key: notice.key }).pipe(
      // Surface a failed delivery to the host without repeating the external call in the policy.
      Effect.catchTag("TeamChannelUnavailable", () =>
        Effect.die(Invariant.make({ message: "the team channel did not take the notice" }))
      )
    )
  })
})
