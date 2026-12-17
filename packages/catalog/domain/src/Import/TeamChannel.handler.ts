/**
 * The signed-in administrator supplies the organization and member IDs. Decode the
 * pasted channel after authorization so an invalid ID gets a specific refusal.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { InvalidTeamChannel, TeamChannelDestination } from "@inventory/catalog-contract/Catalog.contract"
import { DiscordChannelId } from "@inventory/catalog-contract/Import/values/DiscordChannelId.value"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TeamChannelSetting, TeamChannelWriter } from "./TeamChannelSetting.port.ts"

type Destination = TeamChannelDestination
type Refused = Forbidden | StorageUnavailable

/**
 * Any member reads their own organization's channel; only an administrator replaces or clears it.
 *
 * @category programs
 */
export const teamChannelEndpoints = Effect.gen(function* () {
  const settings = yield* TeamChannelSetting
  const writer = yield* TeamChannelWriter
  const teamChannel = Effect.fn("imports.teamChannel")(function* (): Effect.fn.Return<
    Destination,
    StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    return TeamChannelDestination.make({ channelId: yield* settings.channelOf(actor.organizationId) })
  })
  const setTeamChannel = Effect.fn("imports.setTeamChannel")(function* ({
    payload
  }: {
    readonly payload: { readonly channelId: string }
  }): Effect.fn.Return<Destination, Refused | InvalidTeamChannel, CurrentActor> {
    const actor = yield* requireRole("admin")
    const channelId = yield* DiscordChannelId.decodeEffect(payload.channelId).pipe(
      Effect.mapError(() =>
        InvalidTeamChannel.make({
          reason: "Enter 1 to 20 digits. In Discord, use Copy Channel ID and paste the number here."
        })
      )
    )
    yield* writer.setChannel({ organizationId: actor.organizationId, channelId, setBy: actor.id })
    return TeamChannelDestination.make({ channelId: O.some(channelId) })
  })
  const clearTeamChannel = Effect.fn("imports.clearTeamChannel")(function* (): Effect.fn.Return<
    Destination,
    Refused,
    CurrentActor
  > {
    const actor = yield* requireRole("admin")
    yield* writer.clearChannel(actor.organizationId)
    return TeamChannelDestination.make({ channelId: O.none() })
  })
  return { teamChannel, setTeamChannel, clearTeamChannel }
})
