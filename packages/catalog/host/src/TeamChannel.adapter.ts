/**
 * Deliver a catalog notice to the organization's configured Discord channel.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"
import type * as HttpClient from "effect/http/HttpClient"

import * as Credentials from "@distilled.cloud/discord/Credentials"
import { createMessage } from "@distilled.cloud/discord/discord"

import { TeamChannel, TeamChannelUnavailable } from "@inventory/catalog-domain/Import/TeamChannel.external"
import { TeamChannelOff } from "@inventory/catalog-domain/Import/TeamChannel.memory"
import { TeamChannelSetting } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"

import { discordBotToken } from "./AiSettings.config.ts"

const nonceOf = (key: string): Effect.Effect<string> =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))).pipe(
    Effect.map((digest) => Hex.encode(new Uint8Array(digest).subarray(0, 12)))
  )

const plainText = Str.replace(/[\\*_~`|<>[\]#]/g, "\\$&")
const suppressEmbeds = 4

/**
 * The team channel posts through Discord with the configured bot credentials.
 *
 * **Details**
 *
 * A retry uses the same 24-character nonce. Discord enforces it within its recent-message deduplication window.
 * The request disables mentions and link previews.
 *
 * @see {@link TeamChannelFromSettings} for the layer that reads the bot token
 * @category layers
 */
export const TeamChannelViaDiscord = TeamChannel.toLayer(
  Effect.gen(function* () {
    const settings = yield* TeamChannelSetting
    const discord = yield* Effect.context<Credentials.Credentials | HttpClient.HttpClient>()
    const post: TeamChannel["Service"]["post"] = ({ organizationId, text, key }) =>
      settings.channelOf(organizationId).pipe(
        Effect.mapError(() => TeamChannelUnavailable.make({})),
        Effect.flatMap((channel): ReturnType<TeamChannel["Service"]["post"]> => {
          if (O.isNone(channel)) return Effect.succeed({ posted: "NoChannel" } as const)
          return nonceOf(key).pipe(
            Effect.flatMap((nonce) =>
              createMessage({
                channel_id: channel.value,
                content: plainText(text),
                nonce,
                enforce_nonce: true,
                allowed_mentions: { parse: [] },
                flags: suppressEmbeds
              }).pipe(Effect.provideContext(discord))
            ),
            Effect.mapBoth({
              onSuccess: () => ({ posted: "Posted" }) as const,
              onFailure: () => TeamChannelUnavailable.make({})
            })
          )
        })
      )
    return TeamChannel.of({ post })
  })
)

/**
 * The Worker enables team notices when it has a Discord bot token.
 *
 * **Details**
 *
 * An unset or blank token uses the off adapter. A configured bot still needs an organization's channel before a
 * notice can be sent.
 *
 * @see {@link TeamChannelViaDiscord} for delivery and nonce handling
 * @category layers
 */
export const TeamChannelFromSettings: Layer.Layer<
  Layer.Success<typeof TeamChannelOff>,
  Config.ConfigError,
  TeamChannelSetting | HttpClient.HttpClient
> = Layer.unwrap(
  Effect.gen(function* () {
    const token = yield* discordBotToken
    return O.isNone(token)
      ? TeamChannelOff
      : TeamChannelViaDiscord.pipe(Layer.provide(Credentials.credentials({ token: token.value })))
  })
)
