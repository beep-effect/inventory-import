/**
 * Start and stop of the feed's services, one at a time in a checkout.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as HttpClient from "effect/http/HttpClient"

import { comparisonTables } from "@inventory/catalog-host/ComparisonCopy"

import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"
import { FeedSecrets } from "./Feed.schema.ts"
import { feedProject } from "./Feed.service.ts"
import { startFeed } from "./FeedStart.task.ts"

type FeedError = CommandFailed | ToolUnstarted | Config.ConfigError | PlatformError.PlatformError
type FeedServices = App | FileSystem.FileSystem | Path.Path

const down = Effect.fn("feed.down")(function* (): Effect.fn.Return<void, FeedError, FeedServices> {
  const feed = yield* feedProject
  // Compose asks for every variable of the file, whatever it is about to do.
  yield* feed.compose({ known: FeedSecrets.mint(), words: ["down", "--volumes"] })
  yield* feed.remove
  yield* Console.log("Inventory feed stopped and removed, with its copy.")
})

/** Starts a feed where there is none, and leaves none behind when it cannot. */
const fresh = Effect.fn("feed.fresh")(function* (): Effect.fn.Return<
  void,
  FeedError,
  FeedServices | HttpClient.HttpClient
> {
  const feed = yield* feedProject
  const there = yield* feed.secrets
  if (O.isSome(there))
    return yield* CommandFailed.make({
      message: "This checkout already has an inventory feed. Remove it with bun run beep app feed down."
    })
  yield* startFeed(comparisonTables).pipe(
    Effect.onError(() =>
      down().pipe(
        Effect.catch(({ message }) =>
          Console.warn(`The feed was not removed. Run bun run beep app feed down. ${message}`)
        )
      )
    )
  )
})

const work = { up: () => startFeed(comparisonTables), fresh, down }
type Verb = keyof typeof work
const words: R.ReadonlyRecord<Verb, ReadonlyArray<string>> = { up: ["up"], fresh: ["up", "--fresh"], down: ["down"] }

/**
 * Starts the feed, or stops and removes it, while no other command of this checkout does either.
 *
 * **Details**
 *
 * It runs the same command again as a child that holds the lock, and the child does the work. `fresh` starts a feed
 * only where there is none. It looks under the lock, so a feed that is just being started counts as there.
 *
 * @category programs
 */
export const locked = Effect.fn("feed.locked")(function* (
  verb: Verb
): Effect.fn.Return<void, FeedError | ToolExited, FeedServices | HttpClient.HttpClient> {
  const app = yield* App
  const feed = yield* feedProject
  const lock = app.file(".wrangler", "private-feed", "lifecycle.lock")
  const held = yield* Config.option(Config.String("INVENTORY_FEED_LOCK"))
  if (O.contains(held, lock)) return yield* work[verb]()
  yield* feed.prepare
  const code = yield* app.attach({
    command: "flock",
    args: ["--close", lock, "bun", "cli/src/bin.main.ts", "feed", ...words[verb]],
    env: R.singleton("INVENTORY_FEED_LOCK", lock)
  })
  if (code !== 0) return yield* ToolExited.make({ tool: "feed", code })
})
