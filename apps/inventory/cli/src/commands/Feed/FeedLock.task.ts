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
import type { CommandFailed, ToolUnstarted } from "../../Cli.errors.ts"
import { ToolExited } from "../../Cli.errors.ts"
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

/**
 * Starts the feed, or stops and removes it, while no other command of this checkout does either.
 *
 * **Details**
 *
 * It runs the same command again as a child that holds the lock, and the child does the work.
 *
 * @category programs
 */
export const locked = Effect.fn("feed.locked")(function* (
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
