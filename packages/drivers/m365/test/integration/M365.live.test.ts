/**
 * The delegated lane against Microsoft Graph itself: it lists a site's document libraries, downloads a file and reads a
 * message. The case skips unless every `M365_*` setting it needs is set, not blank and not an unresolved `op://`
 * reference.
 *
 * @packageDocumentation
 */

import { describe, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { TestContext } from "vitest"

import type { M365Shape } from "@beep/m365/M365"
import {
  M365,
  M365DownloadDriveItemContentRequest,
  M365DriveItemDownload,
  M365GetMessageRequest,
  M365ListDrivesRequest
} from "@beep/m365/M365"
import { M365ConfigInput } from "@beep/m365/M365Config"
import type { M365Error } from "@beep/m365/M365Error"

import { LiveLane, liveLaneLayer } from "../support/liveLane.ts"
import { setting } from "../support/liveSettings.ts"

const SKIP_MESSAGE =
  "Live Graph calls need M365_CLIENT_ID, M365_TENANT_ID, M365_TOKEN_CACHE_PATH and M365_LIVE_{SITE,DRIVE,ITEM,MESSAGE}_ID."

/** Every setting the case needs, or none when one is missing. */
const liveEnv = Effect.all(
  {
    clientId: setting("M365_CLIENT_ID"),
    driveId: setting("M365_LIVE_DRIVE_ID"),
    itemId: setting("M365_LIVE_ITEM_ID"),
    messageId: setting("M365_LIVE_MESSAGE_ID"),
    siteId: setting("M365_LIVE_SITE_ID"),
    tenantId: setting("M365_TENANT_ID"),
    tokenCachePath: setting("M365_TOKEN_CACHE_PATH")
  },
  { concurrency: 1 }
).pipe(Effect.map(O.all))

/** The settings of the live case. */
interface LiveEnv {
  readonly clientId: string
  readonly driveId: string
  readonly itemId: string
  readonly messageId: string
  readonly siteId: string
  readonly tenantId: string
  readonly tokenCachePath: string
}

/** The live delegated lane for the settings. */
const liveLayer = (env: LiveEnv): Layer.Layer<M365, M365Error> =>
  M365.makeLiveLayer(
    M365ConfigInput.make({
      clientId: env.clientId,
      tenantId: env.tenantId,
      tokenCachePath: O.some(env.tokenCachePath)
    }),
    {}
  )

/** The delegated lane of the suite, with the settings the case reads beside it. */
const liveLane = liveLaneLayer({
  env: liveEnv,
  layer: liveLayer,
  userId: () => O.none()
})

/** Lists the site's drives, downloads the item and reads the message. */
const readEverything = Effect.fnUntraced(function* (input: {
  readonly env: LiveEnv
  readonly m365: M365Shape
}): Effect.fn.Return<void, M365Error | Config.ConfigError> {
  const { env, m365 } = input
  const userId = yield* setting("M365_LIVE_USER_ID")
  const drives = yield* m365.listDrives(M365ListDrivesRequest.make({ siteId: O.some(env.siteId) }))
  const download = yield* m365.downloadDriveItemContent(
    M365DownloadDriveItemContentRequest.make({ driveId: env.driveId, itemId: env.itemId })
  )
  const message = yield* m365.getMessage(M365GetMessageRequest.make({ messageId: env.messageId, userId }))
  const downloaded = M365DriveItemDownload.guards.M365DownloadedContent(download)
    ? download.bytes.byteLength > 0
    : Str.isNonEmpty(download.reason)

  assertTrue(A.isReadonlyArrayNonEmpty(drives.value))
  assertTrue(Str.isNonEmpty(message.id))
  assertTrue(downloaded)
})

describe("@beep/m365 live integration (M365_*)", () => {
  layer(liveLane, { excludeTestServices: true, timeout: "60 seconds" })("the delegated lane", (it) => {
    it.effect(
      "lists a document library, downloads a file, and reads a message",
      Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<
        void,
        M365Error | Config.ConfigError,
        LiveLane
      > {
        const lane = yield* LiveLane
        const env = yield* liveEnv
        const ready = O.all({ env, found: lane.found })
        yield* O.match(ready, {
          onNone: () => Effect.sync(() => context.skip(SKIP_MESSAGE)),
          onSome: ({ env: settings, found }) => readEverything({ env: settings, m365: found.m365 })
        })
      })
    )
  })
})
