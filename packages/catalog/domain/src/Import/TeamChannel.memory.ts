/**
 * The team channel when sending is disabled.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { TeamChannel } from "./TeamChannel.external.ts"
import { TeamChannelSettingEmpty } from "./TeamChannelSetting.port.ts"

/**
 * A team channel that posts nothing.
 *
 * **Details**
 *
 * There is no external call for a story to record when delivery is off.
 *
 * @see {@link TeamChannel} for the notice contract
 * @category layers
 */
export const TeamChannelOff = TeamChannel.toLayer(
  Effect.succeed({ post: () => Effect.succeed({ posted: "Off" } as const) })
)

/**
 * No organization has a team channel, and the channel posts nothing.
 *
 * **Details**
 *
 * The notice policy asks the setting first, so no story or test that confirms an import sees a channel call.
 *
 * @see {@link TeamChannelOff} for the channel it pairs with
 * @category layers
 */
export const TeamChannelUnset = Layer.merge(TeamChannelOff, TeamChannelSettingEmpty)
