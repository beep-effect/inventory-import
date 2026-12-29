/**
 * The inventory feed's local services (the feed folder's compose file): PostgreSQL 18 with the copy of the inventory,
 * and Electric, which reads it out. Start, inspect and stop this checkout's own project, and copy the inventory of a
 * running site into it.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Digest from "effect/crypto/Digest"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"

import { ComparisonCopyLive, comparisonTables } from "@inventory/catalog-host/ComparisonCopy"
import { RemoteChangeLog, relayInventory } from "@inventory/catalog-host/RemoteChangeLog"

import { feedPaths } from "../../../../src/server/ComparisonFeed.rules.ts"
import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { databaseUrl, hasStopped, isLoopback, relayText, runningText } from "./Feed.rules.ts"
import { FeedSecrets } from "./Feed.schema.ts"
import { feedProject } from "./Feed.service.ts"

type FeedError = CommandFailed | ToolUnstarted | Config.ConfigError | PlatformError.PlatformError
type FeedServices = App | FileSystem.FileSystem | Path.Path

/** Electric answers its health check with 200 once it replicates, and with 202 while it starts. */
const electricAnswers = (port: number): Effect.Effect<boolean, never, HttpClient.HttpClient> =>
  HttpClient.get(`http://127.0.0.1:${port}/v1/health`).pipe(
    Effect.map(({ status }) => status === 200),
    Effect.timeout("3 seconds"),
    Effect.orElseSucceed(() => false)
  )

const absent = "The inventory feed is not up. Start it with bun run beep app feed up."

/** Electric stops where its publication is missing, so the database is made ready before it starts. */
const up = Effect.fn("feed.up")(function* (): Effect.fn.Return<void, FeedError, FeedServices | HttpClient.HttpClient> {
  const feed = yield* feedProject
  const before = yield* feed.secrets
  // Without its secrets an old volume cannot be opened, and it holds only a copy.
  if (O.isNone(before)) yield* feed.compose({ known: FeedSecrets.mint(), words: ["down", "--volumes"] })
  const known = yield* O.match(before, { onNone: () => feed.mint, onSome: Effect.succeed })
  yield* feed.compose({ known, words: ["up", "--detach", "--wait", "postgres"] })
  const postgres = yield* feed.port({ known, of: "postgres" })
  yield* comparisonTables(databaseUrl({ role: "inventory_relay", password: known.relay, port: postgres })).pipe(
    Effect.mapError(() => CommandFailed.make({ message: "The copy's tables could not be brought up to date." }))
  )
  yield* feed.compose({
    known,
    words: [
      ...["exec", "-T", "postgres", "psql", "--quiet", "--username=postgres", "--dbname=feed"],
      "--file=/feed/publish.sql"
    ]
  })
  yield* feed.compose({ known, words: ["up", "--detach", "electric"] })
  const electric = yield* feed.port({ known, of: "electric" })
  const answered = yield* electricAnswers(electric).pipe(
    Effect.repeat({ schedule: Schedule.spaced("500 millis"), until: (ok) => ok }),
    Effect.timeoutOption("60 seconds")
  )
  if (O.isNone(answered))
    return yield* CommandFailed.make({
      message: `Electric did not answer within a minute. Read its log with docker compose -p ${feed.project} logs electric.`
    })
  yield* feed.publishSettings({ known, postgres, electric })
  yield* Console.log(runningText({ project: feed.project, postgres, electric }))
})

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
  if (O.contains(held, lock)) return yield* verb === "up" ? up() : down()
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
  const stores = ComparisonCopyLive(url).pipe(
    Layer.provideMerge(RemoteChangeLog({ url: new URL(feedPaths.relay, origin).href, secret: known.relaySecret })),
    Layer.provide(Digest.layerWebCrypto)
  )
  const outcomes = yield* Layer.build(stores).pipe(
    Effect.flatMap((context) => Effect.provideContext(relayInventory(), context)),
    Effect.scoped,
    Effect.mapError(() =>
      CommandFailed.make({
        message: "The inventory could not be relayed: the site or the feed's database did not answer."
      })
    )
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
