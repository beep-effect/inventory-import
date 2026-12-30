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
import { flow, identity } from "effect/Function"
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

import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import type { LogPage } from "@inventory/catalog-domain/Comparison/values/LogPage.value"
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
import { databaseFaults } from "./ComparisonFaults.task.ts"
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
 * Start this checkout's feed for the length of the scope. One that is already there is refused and left alone: the
 * journey removes the copy when it ends, and a first sync needs an empty one.
 *
 * @category programs
 */
export const feedForJourney = Effect.fn("journey.feed.start")(function* (): Effect.fn.Return<
  void,
  JourneyFailed,
  FeedServices | Scope.Scope
> {
  // Whether a feed is there is asked under the lock that starts one. Asked before it, a feed that somebody else is
  // just starting would be taken for the journey's own and removed. A start that fails removes what it made itself. One
  // that is killed cannot, and the next start is refused with the command that does. Nothing is removed for it here: a
  // start that ended while it waited for the lock looks the same, and the feed then there is somebody else's.
  yield* Effect.acquireRelease(locked("fresh").pipe(feedStep), () =>
    locked("down").pipe(
      feedStep,
      Effect.catch(({ message }) =>
        Console.warn(`The feed was not removed. Run bun run beep app feed down. ${message}`)
      )
    )
  )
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
  /** Injected faults: a replaced database, sessions that ended, and an entry of the change log that is spoiled or gone. */
  readonly database: ReturnType<typeof databaseFaults>
  /** One pass of the relay, however it ends for each organization. */
  readonly pass: Effect.Effect<ReadonlyArray<RelayOutcome>, JourneyFailed, FeedServices>
  /** One pass of the relay, which must leave every organization current. */
  readonly relay: Effect.Effect<Pass, JourneyFailed, FeedServices>
  /** One pass that breaks after PostgreSQL committed an organization's new changes, before D1 is told. */
  readonly crash: (before: Pass) => Effect.Effect<void, JourneyFailed, FeedServices>
  /** One pass that is handed the changes after `before` a second time. It must leave every organization current. */
  readonly replay: (before: Pass) => Effect.Effect<void, JourneyFailed, FeedServices>
  /** The PostgreSQL transaction that wrote each row of the copy with this item at this cost. */
  readonly copied: (row: CopiedCost) => Effect.Effect<ReadonlyArray<string>, JourneyFailed, FeedServices>
  /** Injected fault: one row of the copy gets an older cost, as if its last update had been missed. */
  readonly missUpdate: (
    row: CopiedCost & { readonly older: string }
  ) => Effect.Effect<void, JourneyFailed, FeedServices>
  /** Electric stops, `meanwhile` runs, and Electric comes back. */
  readonly restartElectric: Outage
  /** As a restart, but the replication slot is dropped before `meanwhile` runs. */
  readonly loseSlot: Outage
}

type Outage = <E, R>(meanwhile: Effect.Effect<void, E, R>) => Effect.Effect<void, E | JourneyFailed, R | FeedServices>

interface CopiedCost {
  readonly sku: string
  readonly cost: string
}

const relayOnce = Effect.fn("journey.feed.relay")(function* (
  asked: Parameters<typeof relayed>[0]
): Effect.fn.Return<Pass, JourneyFailed, FeedServices> {
  const start = yield* Clock.currentTimeMillis
  const outcomes = yield* relayed(asked).pipe(feedStep)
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

const replayed = (origin: string) =>
  Effect.fnUntraced(function* (before: Pass): Effect.fn.Return<void, JourneyFailed, FeedServices> {
    let handed = 0
    yield* relayOnce({
      origin: new URL(origin),
      logged: (log) =>
        ChangeLog.of({
          ...log,
          read: Effect.fnUntraced(function* (asked): Effect.fn.Return<O.Option<LogPage>, StorageUnavailable> {
            const held = HashMap.get(before.heads, asked.organizationId).pipe(
              O.filter((position) => handed === 0 && asked.after > position)
            )
            if (O.isNone(held)) return yield* log.read(asked)
            const page = yield* log.read({ ...asked, after: LogPosition.make(held.value) })
            handed += O.match(page, { onNone: () => 0, onSome: ({ entries }) => entries.length })
            return page
          })
        })
    })
    yield* ensure("The change that the copy already held was not handed to the relay again.")(handed === 1)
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
  const restartElectric: Outage = (meanwhile) => stop.pipe(Effect.andThen(meanwhile), Effect.andThen(start))
  const loseSlot: Outage = (meanwhile) => restartElectric(dropSlot.pipe(Effect.andThen(meanwhile)))
  return { restartElectric, loseSlot }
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
  const { origin, outbox, write } = yield* offlineApp.pipe(
    Effect.provideContext(rehearsal),
    Effect.provideService(ConfigProvider.ConfigProvider, offering)
  )
  const ask = psql(known)
  const plain = { origin: new URL(origin), logged: identity }
  return {
    origin,
    outbox,
    database: databaseFaults(write),
    pass: relayed(plain).pipe(feedStep),
    relay: relayOnce(plain),
    crash: crashed(origin),
    replay: replayed(origin),
    copied: (row) =>
      ask(`SELECT xmin FROM "comparisonRow" WHERE ${itemAt(row)}`).pipe(
        Effect.map(flow(Str.split("\n"), A.filter(Str.isNonEmpty)))
      ),
    missUpdate: Effect.fnUntraced(function* (row): Effect.fn.Return<void, JourneyFailed, FeedServices> {
      const changed = yield* ask(
        `UPDATE "comparisonRow" SET body = replace(body, '"unitCost":"${row.cost}"', '"unitCost":"${row.older}"') WHERE ${itemAt(row)} RETURNING 1`
      )
      yield* ensure("The drill did not change exactly one row of the copy.")(changed === "1")
    }),
    ...electricDrills({ known, port: electric })
  }
})
