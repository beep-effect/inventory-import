/**
 * The inventory feed's local services (the feed folder's compose file): PostgreSQL 18 with the copy of the inventory,
 * and Electric, which reads it out. Start, inspect and stop this checkout's own project, and copy the inventory of a
 * running site into it.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Digest from "effect/crypto/Digest"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { ComparisonCopyLive, comparisonTables } from "@inventory/catalog-host/ComparisonCopy"
import { RemoteChangeLog, relayInventory } from "@inventory/catalog-host/RemoteChangeLog"

import { feedPaths } from "../../../../src/server/ComparisonFeed.data.ts"
import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { journeyFailures } from "../Journey/Journey.service.ts"
import { offlineApp } from "../Journey/OfflineApp.task.ts"
import { builtOffline } from "../Journey/OfflineBuild.task.ts"
import { databaseUrl, hasStopped, isLoopback, relayRefusal, relayText, siteText } from "./Feed.rules.ts"
import { FeedSecrets } from "./Feed.schema.ts"
import { feedProject } from "./Feed.service.ts"
import { electricAnswers, startFeed } from "./FeedStart.task.ts"

type FeedError = CommandFailed | ToolUnstarted | Config.ConfigError | PlatformError.PlatformError
type FeedServices = App | FileSystem.FileSystem | Path.Path

const absent = "The inventory feed is not up. Start it with bun run beep app feed up."

const down = Effect.fn("feed.down")(function* (): Effect.fn.Return<void, FeedError, FeedServices> {
  const feed = yield* feedProject
  // Compose asks for every variable of the file, whatever it is about to do.
  yield* feed.compose({ known: FeedSecrets.mint(), words: ["down", "--volumes"] })
  yield* feed.remove
  yield* Console.log("Inventory feed stopped and removed, with its copy.")
})

/** One start or stop at a time in a checkout. */
const locked = Effect.fn("feed.locked")(function* (
  verb: "up" | "down"
): Effect.fn.Return<void, FeedError | ToolExited, FeedServices | HttpClient.HttpClient> {
  const app = yield* App
  const feed = yield* feedProject
  const lock = app.file(".wrangler", "private-feed", "lifecycle.lock")
  const held = yield* Config.option(Config.String("INVENTORY_FEED_LOCK"))
  if (O.contains(held, lock)) return yield* verb === "up" ? startFeed(comparisonTables) : down()
  yield* feed.prepare
  const code = yield* app.attach({
    command: "flock",
    args: ["--close", lock, "bun", "cli/src/bin.main.ts", "feed", verb],
    env: R.singleton("INVENTORY_FEED_LOCK", lock)
  })
  if (code !== 0) return yield* ToolExited.make({ tool: "feed", code })
})

const status = Effect.fn("feed.status")(function* (): Effect.fn.Return<
  string,
  FeedError,
  FeedServices | HttpClient.HttpClient
> {
  const feed = yield* feedProject
  const secrets = yield* feed.secrets
  if (O.isNone(secrets)) return absent
  const known = secrets.value
  const electric = yield* feed.port({ known, of: "electric" })
  const answers = yield* electricAnswers(electric)
  return answers ? "The inventory feed is up." : absent
})

const unanswered = "The inventory could not be relayed: the site or the feed's database did not answer."

/** Asks the relay's route for nothing, to learn whether it takes this feed's secret. */
const welcomed = Effect.fn("feed.welcomed")(function* ({
  url,
  secret
}: {
  readonly url: string
  readonly secret: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { status } = yield* HttpClientRequest.post(url).pipe(
    HttpClientRequest.bearerToken(secret),
    HttpClientRequest.bodyText("[]", "application/json"),
    HttpClient.execute,
    Effect.scoped,
    Effect.mapError(() => CommandFailed.make({ message: unanswered }))
  )
  const refusal = relayRefusal(status)
  if (O.isSome(refusal)) return yield* CommandFailed.make({ message: refusal.value })
})

/** The offline rehearsal of this checkout with its feed offered, for as long as the command runs. */
const site = Effect.gen(function* () {
  const feed = yield* feedProject
  const settings = yield* feed.settings
  if (O.isNone(settings)) return yield* CommandFailed.make({ message: absent })
  const environment = yield* ConfigProvider.ConfigProvider
  const withFeed = ConfigProvider.fromUnknown({ INVENTORY_FEED: settings.value }).pipe(
    ConfigProvider.orElse(environment)
  )
  const rehearsal = yield* builtOffline
  const { origin, exited } = yield* offlineApp.pipe(
    Effect.provideContext(rehearsal),
    Effect.provideService(ConfigProvider.ConfigProvider, withFeed)
  )
  yield* Console.log(siteText(origin))
  yield* exited
  return yield* CommandFailed.make({ message: "The offline rehearsal stopped." })
}).pipe(Effect.scoped)

const { StepThrew, JourneyFailed } = journeyFailures({
  name: "feed site",
  stepMessage: () => "The offline rehearsal could not be started."
})

const relay = Effect.fn("feed.relay")(function* ({
  origin
}: {
  readonly origin: URL
}): Effect.fn.Return<void, FeedError, FeedServices | HttpClient.HttpClient | SecureRandom.SecureRandom> {
  if (!isLoopback(origin))
    return yield* CommandFailed.make({ message: "The relay reads only a site on this computer: http://127.0.0.1:…" })
  const feed = yield* feedProject
  const secrets = yield* feed.secrets
  if (O.isNone(secrets)) return yield* CommandFailed.make({ message: absent })
  const known = secrets.value
  const port = yield* feed.port({ known, of: "postgres" })
  const url = databaseUrl({ role: "inventory_relay", password: known.relay, port })
  const relayUrl = new URL(feedPaths.relay, origin).href
  yield* welcomed({ url: relayUrl, secret: known.relaySecret })
  const stores = ComparisonCopyLive(url).pipe(
    Layer.provideMerge(RemoteChangeLog({ url: relayUrl, secret: known.relaySecret })),
    Layer.provide(Digest.layerWebCrypto)
  )
  const outcomes = yield* Layer.build(stores).pipe(
    Effect.flatMap((context) => Effect.provideContext(relayInventory(), context)),
    Effect.scoped,
    Effect.mapError(() => CommandFailed.make({ message: unanswered }))
  )
  yield* Console.log(relayText(outcomes))
  if (hasStopped(outcomes))
    return yield* CommandFailed.make({ message: "A stopped copy stays as it was last published." })
})

const origin = Flag.String("origin").pipe(
  Flag.withSchema(S.URLFromString),
  Flag.withDescription("The running offline rehearsal's address, http://127.0.0.1 and its port")
)

/**
 * Start, fill, inspect or stop this checkout's inventory feed.
 *
 * @category commands
 */
export const feedCommand = Command.make("feed").pipe(
  Command.withDescription("The inventory feed's local services, in Docker"),
  example({ words: "--help", does: "Lists the inventory feed's commands" }),
  Command.withSubcommands([
    Command.make("up", {}, () => locked("up")).pipe(
      Command.withDescription("Start the feed's PostgreSQL and Electric and wait until they answer"),
      example({ does: "Starts the inventory feed in Docker and waits until it answers" })
    ),
    Command.make("status", {}, () =>
      status().pipe(
        Effect.catchTag("CommandFailed", () => Effect.succeed(absent)),
        Effect.flatMap(Console.log)
      )
    ).pipe(
      Command.withDescription("Check this checkout's feed without starting it"),
      example({ does: "Reports whether the inventory feed is up" })
    ),
    Command.make("site", {}, () => site.pipe(Effect.catchTags({ StepThrew, JourneyFailed }))).pipe(
      Command.withDescription("Build and serve the offline rehearsal with the feed, until it is stopped"),
      example({ does: "Serves the offline rehearsal with this checkout's inventory feed until Ctrl-C" })
    ),
    Command.make("relay", { origin }, relay).pipe(
      Command.withDescription("Copy the inventory of a running offline rehearsal into the feed, once"),
      example({ words: "--origin http://127.0.0.1:4173", does: "Copies every organization's inventory into the feed" })
    ),
    Command.make("down", {}, () => locked("down")).pipe(
      Command.withDescription("Stop the feed and remove it with its copy"),
      example({ does: "Stops the inventory feed and removes its copy" })
    )
  ])
)
