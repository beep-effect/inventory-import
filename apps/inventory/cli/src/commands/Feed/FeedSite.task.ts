/**
 * What a site is given to offer this checkout's running feed.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as HttpClient from "effect/http/HttpClient"

import type { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { feedAbsent } from "./Feed.rules.ts"
import type { FeedSecrets } from "./Feed.schema.ts"
import { feedProject } from "./Feed.service.ts"
import { electricAnswers } from "./FeedStart.task.ts"

type FeedError = CommandFailed | ToolUnstarted | Config.ConfigError | PlatformError.PlatformError
type FeedServices = App | FileSystem.FileSystem | Path.Path | HttpClient.HttpClient

/**
 * The feed's secrets and the ports Docker publishes for it now, or none unless it answers.
 *
 * @category programs
 */
export const runningFeed = Effect.fn("feed.running")(function* (): Effect.fn.Return<
  O.Option<{ readonly known: FeedSecrets; readonly postgres: number; readonly electric: number }>,
  FeedError,
  FeedServices
> {
  const feed = yield* feedProject
  const secrets = yield* feed.secrets
  if (O.isNone(secrets)) return O.none()
  const known = secrets.value
  // Compose refuses the port of a service that does not run.
  const ports = yield* Effect.all(
    { postgres: feed.port({ known, of: "postgres" }), electric: feed.port({ known, of: "electric" }) },
    { concurrency: 1 }
  ).pipe(
    Effect.asSome,
    Effect.catchTag("CommandFailed", () => Effect.succeedNone)
  )
  if (O.isNone(ports)) return O.none()
  const answers = yield* electricAnswers(ports.value.electric)
  return answers ? O.some({ known, ...ports.value }) : O.none()
})

/**
 * The environment a site starts with to offer the feed: this one, with the feed's settings as `INVENTORY_FEED`.
 *
 * **Details**
 *
 * Docker may publish other ports after a restart, so the settings are written again from the ports of now.
 *
 * @category programs
 */
export const offeringFeed = Effect.fn("feed.offering")(function* (): Effect.fn.Return<
  ConfigProvider.ConfigProvider,
  FeedError,
  FeedServices
> {
  const feed = yield* feedProject
  const running = yield* runningFeed()
  if (O.isNone(running)) return yield* CommandFailed.make({ message: feedAbsent })
  yield* feed.publishSettings(running.value)
  const settings = yield* feed.settings
  if (O.isNone(settings)) return yield* CommandFailed.make({ message: feedAbsent })
  const environment = yield* ConfigProvider.ConfigProvider
  return ConfigProvider.fromUnknown({ INVENTORY_FEED: settings.value }).pipe(ConfigProvider.orElse(environment))
})
