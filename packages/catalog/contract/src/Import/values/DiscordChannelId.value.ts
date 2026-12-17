/**
 * The digits copied from Discord for an organization's team channel.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { codecStatics } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"

/**
 * A Discord channel snowflake
 *
 * @see {@link DiscordChannelId.Encoded} for what a caller supplies: the snowflake's digits as a string
 * @category models
 */
export const DiscordChannelId = S.String.check(S.isPattern(/^[0-9]{1,20}$/)).pipe(
  $I.annotate("DiscordChannelId", { description: "A Discord channel snowflake" }),
  withStatics(codecStatics)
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
