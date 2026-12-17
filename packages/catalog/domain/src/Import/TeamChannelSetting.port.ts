/**
 * The destination an organization chose for its import notices.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"

import type { DiscordChannelId } from "@inventory/catalog-contract/Import/values/DiscordChannelId.value"
import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"

/**
 * A Discord channel snowflake
 *
 * **Details**
 *
 * The Discord ID shared with the HTTP contract.
 *
 * @category models
 */
export { DiscordChannelId } from "@inventory/catalog-contract/Import/values/DiscordChannelId.value"

/**
 * The lookup of an organization's Discord destination.
 *
 * @see {@link TeamChannelSetting} for the service
 * @category services
 */
export interface TeamChannelSettingShape {
  readonly channelOf: (organizationId: OrganizationId) => Effect.Effect<O.Option<DiscordChannelId>, StorageUnavailable>
}

/**
 * The organization setting that selects where a team notice goes.
 *
 * @see {@link TeamChannelSettingEmpty} for the layer without configured channels
 * @category services
 */
export class TeamChannelSetting extends Context.Service<TeamChannelSetting, TeamChannelSettingShape>()(
  $I.id("TeamChannelSetting")
) {}

/**
 * Every organization has an unset team channel.
 *
 * **Details**
 *
 * Memory hosts use this layer to leave delivery off.
 *
 * @see {@link TeamChannelSetting} for the lookup it supplies
 * @category layers
 */
export const TeamChannelSettingEmpty = Layer.sync(TeamChannelSetting, () => {
  const channelOf: TeamChannelSettingShape["channelOf"] = () => Effect.succeedNone
  return TeamChannelSetting.of({ channelOf })
})

/**
 * Changes to the destination made by the organization's administrators.
 *
 * @category services
 */
export interface TeamChannelWriterShape {
  readonly setChannel: (choice: {
    readonly organizationId: OrganizationId
    readonly channelId: DiscordChannelId
    readonly setBy: MemberId
  }) => Effect.Effect<void, StorageUnavailable>
  readonly clearChannel: (organizationId: OrganizationId) => Effect.Effect<void, StorageUnavailable>
}

/**
 * The write side of the team channel setting.
 *
 * @see {@link TeamChannelSetting} for the lookup used by notices
 * @category services
 */
export class TeamChannelWriter extends Context.Service<TeamChannelWriter, TeamChannelWriterShape>()(
  $I.id("TeamChannelWriter")
) {}
