/**
 * The team channel when sending is disabled.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { TeamChannel } from "./TeamChannel.external.ts"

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
