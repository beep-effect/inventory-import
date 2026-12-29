/**
 * The inventory feed of this checkout for one journey: its services, the site that offers it, and the faults a drill
 * puts into them. Closing the scope removes the services, the copy and its secrets.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as FileSystem from "effect/FileSystem"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Schedule from "effect/Schedule"
import type * as Scope from "effect/Scope"
import type * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { RelayOutcome } from "@inventory/catalog-domain/Comparison/values/RelayOutcome.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { App } from "../../App.service.ts"
import type { CommandFailed, ToolExited, ToolUnstarted } from "../../Cli.errors.ts"
import { feedAbsent, relayText } from "../Feed/Feed.rules.ts"
import type { FeedSecrets } from "../Feed/Feed.schema.ts"
import { feedProject } from "../Feed/Feed.service.ts"
import { locked } from "../Feed/FeedLock.task.ts"
import { relayed } from "../Feed/FeedRelay.task.ts"
import { offeringFeed, runningFeed } from "../Feed/FeedSite.task.ts"
import { electricAnswers } from "../Feed/FeedStart.task.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import type { Journey } from "./Journey.service.ts"
import { offlineApp } from "./OfflineApp.task.ts"
import { builtOffline } from "./OfflineBuild.task.ts"
import { ensure } from "./OfflineProbe.task.ts"

type FeedError = CommandFailed | ToolUnstarted | ToolExited | Config.ConfigError | PlatformError.PlatformError

/**
 * What every step on the feed needs.
 *
 * @category models
 */
export type FeedServices = App | FileSystem.FileSystem | Path.Path | HttpClient.HttpClient | SecureRandom.SecureRandom

// Docker's words already have the feed's secrets taken out.
const feedStep = <A, E extends FeedError, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.mapError(({ message }) => JourneyFailed.make({ message: `The inventory feed failed. ${message}` }))
  )

const retried = { schedule: Schedule.spaced("500 millis") }

/** Repeats a question to the feed until the answer is yes. */
const becomes =
  (message: string) =>
  <E, R>(question: Effect.Effect<boolean, E, R>): Effect.Effect<void, E | JourneyFailed, R> =>
    question.pipe(
      Effect.repeat({ ...retried, until: (answered) => answered }),
      Effect.timeoutOption("60 seconds"),
      Effect.flatMap((answered) => ensure(message)(O.isSome(answered)))
    )

/**
 * Start this checkout's feed for the length of the scope. Refuse one that is already there: the journey removes the
 * copy when it ends, and a first sync needs an empty one.
 *
 * @category programs
 */
export const feedForJourney = Effect.fn("journey.feed.start")(function* (): Effect.fn.Return<
  void,
  JourneyFailed,
  FeedServices | Scope.Scope
> {
  const project = yield* feedProject.pipe(feedStep)
  const there = yield* project.secrets.pipe(feedStep)
  yield* ensure("This checkout already has an inventory feed. Remove it with bun run beep app feed down.")(
    O.isNone(there)
  )
  yield* Effect.addFinalizer(() =>
    locked("down").pipe(
      feedStep,
      Effect.catch(({ message }) =>
        Console.warn(`The feed was not removed. Run bun run beep app feed down. ${message}`)
      )
    )
  )
  yield* locked("up").pipe(feedStep)
})

/** How one pass of the relay ended for every organization. */
interface Pass {
  readonly ms: number
  /** The position the copy holds for each organization. */
  readonly heads: HashMap.HashMap<string, number>
}

const headsOf = (outcomes: ReadonlyArray<RelayOutcome>) =>
  HashMap.fromIterable(
    A.map(A.filter(outcomes, RelayOutcome.guards.Current), ({ organizationId, marker }): readonly [string, number] => [
      organizationId,
      marker.cut.position
    ])
  )

/**
 * A site that offers the feed, and what a drill may do to either.
 *
 * @category models
 */
export interface Stand {
  readonly origin: string
  /** Changes of the inventory that the relay has still to take or to prune. */
  readonly outbox: Effect.Effect<number, StepThrew>
  /** Injected fault: the inventory's log takes a new name, as in a replaced database. */
  readonly renewSource: Effect.Effect<number, StepThrew>
  /** One pass of the relay, which must leave every organization current. */
  readonly relay: Effect.Effect<Pass, JourneyFailed, FeedServices>
  /** One pass that breaks after PostgreSQL committed an organization's new changes, before D1 is told. */
  readonly crash: (before: Pass) => Effect.Effect<void, JourneyFailed, FeedServices>
  /** How many rows of the copy hold this item at this cost. */
  readonly copied: (row: CopiedCost) => Effect.Effect<number, JourneyFailed, FeedServices>
  /** Injected fault: one row of the copy gets an older cost, as if its last update had been missed. */
  readonly missUpdate: (
    row: CopiedCost & { readonly older: string }
  ) => Effect.Effect<void, JourneyFailed, FeedServices>
  readonly restartElectric: Effect.Effect<void, JourneyFailed, FeedServices>
  /** Electric comes back to a database that no longer has its replication slot. */
  readonly loseSlot: Effect.Effect<void, JourneyFailed, FeedServices>
}

interface CopiedCost {
  readonly sku: string
  readonly cost: string
}

const relayOnce = Effect.fn("journey.feed.relay")(function* (
  origin: string
): Effect.fn.Return<Pass, JourneyFailed, FeedServices> {
  const start = yield* Clock.currentTimeMillis
  const outcomes = yield* relayed({ origin: new URL(origin), logged: identity }).pipe(feedStep)
  const ms = (yield* Clock.currentTimeMillis) - start
  yield* ensure(`The relay left an organization behind. ${relayText(outcomes)}`)(
    A.isReadonlyArrayNonEmpty(outcomes) && A.every(outcomes, RelayOutcome.guards.Current)
  )
  return { ms, heads: headsOf(outcomes) }
})

const crashed = (origin: string) =>
  Effect.fnUntraced(function* (before: Pass): Effect.fn.Return<void, JourneyFailed, FeedServices> {
    let refused = 0
    const ended = yield* relayed({
      origin: new URL(origin),
      logged: (log) =>
        ChangeLog.of({
          ...log,
          acknowledge: Effect.fnUntraced(function* (reached): Effect.fn.Return<void, StorageUnavailable> {
            const known = HashMap.get(before.heads, reached.organizationId)
            if (!O.exists(known, (position) => reached.position > position)) return yield* log.acknowledge(reached)
            refused++
            // The relay tries lost storage again. An interruption ends the pass here, as a killed process would.
            return yield* Effect.interrupt
          })
        })
    }).pipe(feedStep, Effect.exit)
    yield* ensure("The relay did not break between the copy's commit and its acknowledgment.")(
      Exit.isFailure(ended) && refused === 1
    )
  })

/** One statement run as the copy's owner. It gives the rows alone, and the statement holds no secret. */
const psql = (known: FeedSecrets) =>
  Effect.fnUntraced(function* (statement: string): Effect.fn.Return<string, JourneyFailed, FeedServices> {
    const project = yield* feedProject.pipe(feedStep)
    const said = yield* project
      .compose({
        known,
        words: [
          ...["exec", "-T", "postgres", "psql", "--quiet", "--tuples-only", "--no-align"],
          ...["--username=postgres", "--dbname=feed", `--command=${statement}`]
        ]
      })
      .pipe(feedStep)
    return Str.trim(said)
  })

const itemAt = ({ sku, cost }: CopiedCost) =>
  `kind = 'Item' AND item ILIKE '%/${sku}' AND body LIKE '%"unitCost":"${cost}"%'`

const electricDrills = ({ known, port }: { readonly known: FeedSecrets; readonly port: number }) => {
  const ask = psql(known)
  const compose = Effect.fnUntraced(function* (
    words: ReadonlyArray<string>
  ): Effect.fn.Return<void, JourneyFailed, FeedServices> {
    const project = yield* feedProject.pipe(feedStep)
    // The site knows Electric by the port it was started with.
    yield* project.compose({ known, words, electric: O.some(port) }).pipe(feedStep)
  })
  const stop = compose(["stop", "electric"])
  const start = compose(["up", "--detach", "--no-deps", "electric"]).pipe(
    Effect.andThen(electricAnswers(port).pipe(becomes("Electric did not answer within a minute of its restart.")))
  )
  const idleSlots = ask("SELECT count(*) FROM pg_replication_slots WHERE NOT active")
  const dropSlot = Effect.gen(function* () {
    yield* idleSlots.pipe(
      Effect.map((idle) => idle === "1"),
      becomes("Electric's replication slot stayed in use after it stopped.")
    )
    yield* ask("SELECT pg_drop_replication_slot(slot_name) FROM pg_replication_slots WHERE NOT active")
    const left = yield* ask("SELECT count(*) FROM pg_replication_slots")
    yield* ensure("The replication slot was not dropped.")(left === "0")
  })
  return {
    restartElectric: stop.pipe(Effect.andThen(start)),
    loseSlot: stop.pipe(Effect.andThen(dropSlot), Effect.andThen(start))
  }
}

/**
 * Build the site and serve it with the feed that `feedForJourney` started.
 *
 * @category programs
 */
export const comparisonStand = Effect.fn("journey.feed.stand")(function* (): Effect.fn.Return<
  Stand,
  JourneyFailed | StepThrew,
  FeedServices | Journey | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope | Stdio.Stdio
> {
  const running = yield* runningFeed().pipe(feedStep)
  if (O.isNone(running)) return yield* JourneyFailed.make({ message: feedAbsent })
  const { known, electric } = running.value
  const offering = yield* offeringFeed().pipe(feedStep)
  const rehearsal = yield* builtOffline.pipe(JourneyFailed.mapError())
  const { origin, outbox, renewSource } = yield* offlineApp.pipe(
    Effect.provideContext(rehearsal),
    Effect.provideService(ConfigProvider.ConfigProvider, offering)
  )
  const ask = psql(known)
  return {
    origin,
    outbox,
    renewSource,
    relay: relayOnce(origin),
    crash: crashed(origin),
    copied: (row) => ask(`SELECT count(*) FROM "comparisonRow" WHERE ${itemAt(row)}`).pipe(Effect.map(Number)),
    missUpdate: Effect.fnUntraced(function* (row): Effect.fn.Return<void, JourneyFailed, FeedServices> {
      const changed = yield* ask(
        `UPDATE "comparisonRow" SET body = replace(body, '"unitCost":"${row.cost}"', '"unitCost":"${row.older}"') WHERE ${itemAt(row)} RETURNING 1`
      )
      yield* ensure("The drill did not change exactly one row of the copy.")(changed === "1")
    }),
    ...electricDrills({ known, port: electric })
  }
})
