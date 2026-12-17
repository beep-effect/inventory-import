/**
 * The Discord adapter's configuration and outgoing request, over a scripted HTTP client.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { MessageResponse } from "@distilled.cloud/discord/discord"
import { RuntimeContext } from "alchemy/RuntimeContext"

import { UnknownValue } from "@beep/schema/Wire"

import type { TeamChannelUnavailable } from "@inventory/catalog-domain/Import/TeamChannel.external"
import { TeamChannel } from "@inventory/catalog-domain/Import/TeamChannel.external"
import type { TeamChannelSettingShape } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { TeamChannelSetting, TeamChannelSettingEmpty } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { TeamChannelFromSettings } from "@inventory/catalog-host/TeamChannel"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"

const channelId = "123456789012345678"
const notice: Parameters<TeamChannel["Service"]["post"]>[0] = {
  organizationId: OrganizationId.make("org_prairie"),
  text: "Ana Ruiz imported 149 items: 3 changed, 2 left out.",
  key: "Import/test/2"
}
const nonce = "361c438f140b39e2859263b8"

const message: MessageResponse = {
  id: "234567890123456789",
  channel_id: channelId,
  author: {
    id: "345678901234567890",
    username: "inventory-test",
    avatar: null,
    discriminator: "0",
    public_flags: 0,
    flags: 0,
    bot: true,
    global_name: null,
    primary_guild: null
  },
  content: notice.text,
  type: 0,
  mentions: [],
  mention_roles: [],
  attachments: [],
  embeds: [],
  timestamp: "2026-12-17T12:00:00.000Z",
  edited_timestamp: null,
  flags: 4,
  components: [],
  pinned: false,
  mention_everyone: false,
  tts: false
}

const RequestBody = UnknownValue.FromJson.decodeUnknownOption

const configuredChannel = Layer.sync(TeamChannelSetting, () => {
  const channelOf: TeamChannelSettingShape["channelOf"] = (organizationId) =>
    Effect.succeed(O.liftPredicate(channelId, () => organizationId === notice.organizationId))
  return TeamChannelSetting.of({ channelOf })
})

const forbiddenHttp = Layer.sync(HttpClient.HttpClient, () =>
  HttpClient.make(() => Effect.die(Invariant.make({ message: "Discord must receive no request" })))
)

const scriptedDiscord = Layer.sync(HttpClient.HttpClient, () =>
  HttpClient.make((request) => {
    expect(request.method).toBe("POST")
    expect(request.url).toBe(`https://discord.com/api/v10/channels/${channelId}/messages`)
    expect(request.headers.authorization).toBe("Bot scripted-token")
    expect(request.body).toBeInstanceOf(HttpBody.Uint8Array)
    if (!(request.body instanceof HttpBody.Uint8Array)) {
      return Effect.die(Invariant.make({ message: "Expected a JSON request body" }))
    }
    expect(RequestBody(new TextDecoder().decode(request.body.body))).toEqual(
      O.some(
        expect.objectContaining({
          content: notice.text,
          nonce,
          enforce_nonce: true,
          allowed_mentions: { parse: [] },
          flags: 4
        })
      )
    )
    return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json(message)))
  })
)

const withSettings = (config: {
  readonly token: string
  readonly http: Layer.Layer<HttpClient.HttpClient>
  readonly channel: Layer.Layer<TeamChannelSetting>
}) =>
  TeamChannelFromSettings.pipe(
    Layer.provide(config.http),
    Layer.provide(config.channel),
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromUnknown({ DISCORD_BOT_TOKEN: config.token }, { preserveEmptyStrings: true })
      )
    ),
    Layer.provideMerge(RuntimeContext.phantom)
  )

type Posting = Context.Service.Identifier<typeof TeamChannel> | RuntimeContext

const expectPost = (posted: "Off" | "NoChannel") =>
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TeamChannelUnavailable, Posting> {
    const channel = yield* TeamChannel
    const result = yield* channel.post(notice)
    expect(result).toEqual({ posted })
  })

layer(withSettings({ token: "  ", http: forbiddenHttp, channel: configuredChannel }))("a blank token", (it) => {
  it.effect("keeps the channel off without making an HTTP request", expectPost("Off"))
})

layer(withSettings({ token: "scripted-token", http: forbiddenHttp, channel: TeamChannelSettingEmpty }))(
  "a bot with no organization channel",
  (it) => {
    it.effect("makes no HTTP request", expectPost("NoChannel"))
  }
)

layer(withSettings({ token: "scripted-token", http: scriptedDiscord, channel: configuredChannel }))(
  "a bot with a configured channel",
  (it) => {
    it.effect(
      "posts the notice with the same nonce when the event is delivered again",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, TeamChannelUnavailable, Posting> {
        const channel = yield* TeamChannel
        const first = yield* channel.post(notice)
        const retry = yield* channel.post(notice)
        expect(first).toEqual({ posted: "Posted" })
        expect(retry).toEqual(first)
      })
    )
  }
)

const failedLookup = Layer.sync(TeamChannelSetting, () => {
  const channelOf: TeamChannelSettingShape["channelOf"] = () => Effect.fail(StorageUnavailable.make({ during: "Read" }))
  return TeamChannelSetting.of({ channelOf })
})

layer(withSettings({ token: "scripted-token", http: forbiddenHttp, channel: failedLookup }))(
  "an unavailable channel lookup",
  (it) => {
    it.effect(
      "reports a retryable delivery failure without contacting Discord",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Posting> {
        const channel = yield* TeamChannel
        const failure = yield* channel.post(notice).pipe(Effect.flip, Effect.orDie)
        expect(failure._tag).toBe("TeamChannelUnavailable")
      })
    )
  }
)
