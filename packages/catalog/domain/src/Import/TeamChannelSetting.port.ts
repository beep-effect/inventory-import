/**
 * The destination an organization chose for its import notices.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import type { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"

/**
 * A Discord channel snowflake
 *
 * @see {@link TeamChannelSetting} for the organization's configured destination
 * @see {@link DiscordChannelId.Encoded} for what a caller supplies: the snowflake's digits as a string
 * @category models
 */
export const DiscordChannelId = S.String.check(S.isPattern(/^[0-9]{1,20}$/)).pipe(
  $I.annotate("DiscordChannelId", { description: "A Discord channel snowflake" })
)

/** A Discord channel snowflake */
export type DiscordChannelId = typeof DiscordChannelId.Type

export declare namespace DiscordChannelId {
  /**
   * The `DiscordChannelId` shape as it is encoded.
   *
   * @see {@link DiscordChannelId} for the check the schema reads these digits through
   * @category models
   */
  export type Encoded = string
}

/**
 * The lookup of an organization's Discord destination.
 *
 * @see {@link TeamChannelSetting} for the service
 * @category services
 */
export interface TeamChannelSettingShape {
  readonly channelOf: (organizationId: OrganizationId) => Effect.Effect<O.Option<DiscordChannelId>>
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
 * This layer is used until the organization setting is stored.
 *
 * @see {@link TeamChannelSetting} for the lookup it supplies
 * @category layers
 */
export const TeamChannelSettingEmpty = Layer.sync(TeamChannelSetting, () => {
  const channelOf: TeamChannelSettingShape["channelOf"] = () => Effect.succeedNone
  return TeamChannelSetting.of({ channelOf })
})
