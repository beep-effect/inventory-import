/**
 * The team channel and the import mail when sending is disabled.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { NoticeRecipientsEmpty } from "@inventory/kernel/NoticeRecipients"

import { ImportMailer } from "./ImportMailer.external.ts"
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
 * An import mailer that sends nothing.
 *
 * @see {@link ImportMailer} for the notice contract
 * @category layers
 */
export const ImportMailerOff = ImportMailer.toLayer(
  Effect.succeed({ send: () => Effect.succeed({ delivery: "NotSent" } as const) })
)

/**
 * No organization has a team channel, no member is found for a notice, and neither sender is on.
 *
 * **Details**
 *
 * Each notice policy looks for its recipient first, so no story or test that confirms an import sees a send.
 *
 * @see {@link TeamChannelOff} for the channel that posts nothing
 * @see {@link ImportMailerOff} for the mailer that sends nothing
 * @category layers
 */
export const ImportNoticesOff = Layer.mergeAll(
  TeamChannelOff,
  TeamChannelSettingEmpty,
  ImportMailerOff,
  NoticeRecipientsEmpty
)
