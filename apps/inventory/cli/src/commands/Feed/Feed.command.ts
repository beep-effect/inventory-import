/**
 * The inventory feed's local services (the feed folder's compose file): PostgreSQL 18 with the copy of the inventory,
 * and Electric, which reads it out. Start, inspect and stop this checkout's own project, and copy the inventory of a
 * running site into it.
 *
 * @packageDocumentation
 */

import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { journeyFailures } from "../Journey/Journey.service.ts"
import { offlineApp } from "../Journey/OfflineApp.task.ts"
import { builtOffline } from "../Journey/OfflineBuild.task.ts"
import { feedAbsent, hasStopped, relayText, siteText } from "./Feed.rules.ts"
import { locked } from "./FeedLock.task.ts"
import { relayed } from "./FeedRelay.task.ts"
import { offeringFeed, runningFeed } from "./FeedSite.task.ts"

const status = runningFeed().pipe(
  Effect.map((running) => (O.isSome(running) ? "The inventory feed is up." : feedAbsent)),
  Effect.catchTag("CommandFailed", () => Effect.succeed(feedAbsent))
)

/** The offline rehearsal of this checkout with its feed offered, for as long as the command runs. */
const site = Effect.gen(function* () {
  // Asked before the build, which takes a while.
  const withFeed = yield* offeringFeed()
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
}): Effect.fn.Return<void, Effect.Error<ReturnType<typeof relayed>>, Effect.Services<ReturnType<typeof relayed>>> {
  const outcomes = yield* relayed({ origin, logged: identity })
  yield* Console.log(relayText(outcomes))
  if (hasStopped(outcomes))
    return yield* CommandFailed.make({ message: "A stopped copy stays as it was last published." })
})

const origin = Flag.String("origin").pipe(
  Flag.withSchema(S.URLFromString),
  Flag.withDescription("The running offline rehearsal's address, http://127.0.0.1 and its port")
)

const fresh = Flag.Boolean("fresh").pipe(
  Flag.withDescription("Refuse a feed that is already there, and remove one that could not be started")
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
    Command.make("up", { fresh }, ({ fresh }) => locked(fresh ? "fresh" : "up")).pipe(
      Command.withDescription("Start the feed's PostgreSQL and Electric and wait until they answer"),
      example({ does: "Starts the inventory feed in Docker and waits until it answers" })
    ),
    Command.make("status", {}, () => Effect.flatMap(status, Console.log)).pipe(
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
