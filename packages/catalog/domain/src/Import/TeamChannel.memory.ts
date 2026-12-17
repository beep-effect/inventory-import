/**
 * The team channel when sending is disabled.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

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
export const TeamChannelOff = Layer.sync(TeamChannel, () => {
  const post: TeamChannel["Service"]["post"] = () => Effect.succeed({ posted: "Off" })
  return TeamChannel.of({ post })
})
