/**
 * What a full disk does to a save: with the reserve, without it, after a reload and once there is room again, and what
 * it does to the first save of a whole file. The browser's own limit for the origin is lowered to just above what it stores, and the worker is used as the app uses it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Console from "effect/Console"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import type { BrowserMissing, StepThrew } from "../Journey/Journey.errors.ts"
import { JourneyFailed } from "../Journey/Journey.errors.ts"
import type { Journey } from "../Journey/Journey.service.ts"
import type { Session } from "../Journey/OfflineBrowser.task.ts"
import { step } from "../Journey/Sample.task.ts"
import {
  asked,
  conditions,
  loaded,
  measureFolder,
  measureProfile,
  opened,
  required,
  storedBytes
} from "./MeasureSession.task.ts"
import { measureSite } from "./MeasureSite.task.ts"
import { Ask, Attempt, Outcome, SpaceReading } from "./OfflineMeasure.schema.ts"
import { syntheticFile } from "./SyntheticFile.rules.ts"
import { syntheticInventory } from "./SyntheticInventory.task.ts"

declare global {
  // The database worker's own scope, where the listener below keeps what it heard.
  var idbAborts: Array<string> | undefined
}

/** Chromium goes on using the room it last worked out for up to 30 seconds after the limit changed. */
const roomForgotten = "35 seconds"

const databaseWorker = (session: Session) =>
  Effect.fromOption(A.findFirst(session.page.workers(), (worker) => Str.includes("Database.main")(worker.url()))).pipe(
    Effect.mapError(() => JourneyFailed.make({ message: "The database worker is not running." }))
  )

// PGlite keeps its files in IndexedDB. The worker only answers that a save failed, so listen where the browser says why.
const listenForAborts = Effect.fnUntraced(function* (
  session: Session
): Effect.fn.Return<void, JourneyFailed | StepThrew> {
  const worker = yield* databaseWorker(session)
  yield* step(() =>
    worker.evaluate(() => {
      const heard: Array<string> = []
      globalThis.idbAborts = heard
      const begin = IDBDatabase.prototype.transaction
      IDBDatabase.prototype.transaction = function (...input) {
        const transaction = begin.apply(this, input)
        transaction.addEventListener("abort", () => heard.push(transaction.error?.name ?? "No reason"))
        return transaction
      }
    })
  )
})

const abortsSince = Effect.fnUntraced(function* (
  session: Session
): Effect.fn.Return<ReadonlyArray<string>, JourneyFailed | StepThrew> {
  const worker = yield* databaseWorker(session)
  const heard = yield* step(() => worker.evaluate(() => globalThis.idbAborts?.splice(0) ?? []))
  return A.dedupe(heard)
})

const limitFor = Effect.fnUntraced(function* (input: {
  readonly session: Session
  readonly origin: string
}): Effect.fn.Return<(limit: O.Option<ByteSize.ByteSize>) => Effect.Effect<void, StepThrew>, StepThrew> {
  const { origin, session } = input
  const cdp = yield* step(() => session.context.newCDPSession(session.page))
  return (limit) =>
    step(() =>
      cdp.send("Storage.overrideQuotaForOrigin", {
        origin,
        ...O.match(limit, { onNone: () => ({}), onSome: (size) => ({ quotaSize: ByteSize.toNumberUnsafe(size) }) })
      })
    ).pipe(Effect.asVoid)
})

const anySku = "AAA-0000"

/** Ask for the copy until it holds so many items. The last answer is the outcome, also when the time is up. */
const copyHolds = Effect.fnUntraced(function* (input: {
  readonly session: Session
  readonly items: number
}): Effect.fn.Return<Outcome, JourneyFailed> {
  const { items, session } = input
  const look = asked({ session, ask: Ask.cases.Compare.make({ sku: anySku }) })
  const holds = (outcome: Outcome) => Outcome.guards.Done(outcome) && O.contains(outcome.seen.copied, items)
  let outcome = yield* look
  for (let tries = 0; tries < 90 && !holds(outcome); tries++) {
    yield* Effect.sleep("2 seconds")
    outcome = yield* look
  }
  return outcome
})

/**
 * The room left when the disk is "full". With none, the page refuses a save before it asks the worker. With this
 * little, the write reaches the database and the browser refuses it there.
 */
const almostNone = ByteSize.kibibytes(512)

interface Limited {
  /** Does one thing and writes down how it ended. */
  readonly attempt: (one: {
    readonly tried: string
    readonly run: Effect.Effect<Outcome, JourneyFailed>
  }) => Effect.Effect<Outcome, JourneyFailed | StepThrew>
  readonly attempts: MutableRef.MutableRef<ReadonlyArray<Attempt>>
  /** Lowers the limit to just above what is stored now. */
  readonly fill: Effect.Effect<void, JourneyFailed | StepThrew>
  readonly unlimited: Effect.Effect<void, StepThrew>
}

/** The browser may clear old file versions at any moment, and an edit then finds room. */
const mostEditsUntilFull = 6

/** What a walk does with the browser's limit, and the attempts it has written down so far. */
const limited = Effect.fnUntraced(function* (input: {
  readonly session: Session
  readonly origin: string
}): Effect.fn.Return<Limited, StepThrew> {
  const { session } = input
  const setLimit = yield* limitFor(input)
  const attempts = MutableRef.make(A.empty<Attempt>())
  const limit = MutableRef.make(O.none<ByteSize.ByteSize>())
  const change = Effect.fnUntraced(function* (next: O.Option<ByteSize.ByteSize>): Effect.fn.Return<void, StepThrew> {
    MutableRef.set(limit, next)
    yield* setLimit(next)
  })
  const attempt = Effect.fnUntraced(function* (one: {
    readonly tried: string
    readonly run: Effect.Effect<Outcome, JourneyFailed>
  }): Effect.fn.Return<Outcome, JourneyFailed | StepThrew> {
    const before = yield* storedBytes(session)
    const outcome = yield* one.run
    const aborted = yield* abortsSince(session)
    const after = yield* storedBytes(session)
    yield* Console.error(`${one.tried}: ${outcome._tag}`)
    const written = Attempt.make({ tried: one.tried, limit: MutableRef.get(limit), before, after, outcome, aborted })
    MutableRef.update(attempts, A.append(written))
    return outcome
  })
  const fill = Effect.gen(function* () {
    // The estimate still grows a little for a moment after a save.
    yield* Effect.sleep("5 seconds")
    const used = yield* storedBytes(session)
    yield* change(O.some(ByteSize.sum(used, almostNone)))
    yield* Effect.sleep(roomForgotten)
  })
  return { attempt, attempts, fill, unlimited: change(O.none()) }
})

interface Walk {
  readonly session: Session
  readonly origin: string
  readonly path: string
}

const lookAt = (session: Session) => asked({ session, ask: Ask.cases.Look.make({}) })

const reloaded = Effect.fnUntraced(function* (
  input: Pick<Walk, "session" | "path">
): Effect.fn.Return<void, JourneyFailed | StepThrew> {
  const { session } = input
  yield* loaded(input)
  yield* required({ session, ask: Ask.cases.Open.make({}) })
  yield* listenForAborts(session)
})

/** The first save of a file writes for much longer than an edit, so the disk is full long before the last row. */
const saveFile = Effect.fnUntraced(function* (
  input: Walk
): Effect.fn.Return<ReadonlyArray<Attempt>, JourneyFailed | StepThrew> {
  const { session } = input
  const { attempt, attempts, fill, unlimited } = yield* limited(input)
  const save = asked({ session, ask: Ask.cases.Keep.make({}) })
  yield* fill
  const first = yield* attempt({ tried: "Save a file when full", run: save })
  yield* attempt({ tried: "Read the draft when full", run: lookAt(session) })
  yield* reloaded(input)
  yield* attempt({ tried: "Read the draft when full, after a reload", run: lookAt(session) })
  yield* unlimited
  if (Outcome.guards.Refused(first)) yield* attempt({ tried: "Save the refused file again with room", run: save })
  return MutableRef.get(attempts)
})

/** Edits on a full disk with no reserve left. Gives the last edit tried and how it ended. */
export const editUntilRefused = Effect.fnUntraced(function* (input: {
  readonly limits: Pick<Limited, "attempt" | "fill">
  readonly edit: (nth: number) => Effect.Effect<Outcome, JourneyFailed>
}): Effect.fn.Return<{ readonly nth: number; readonly last: Outcome }, JourneyFailed | StepThrew> {
  const { edit, limits } = input
  let nth = 1
  let last: Outcome
  do {
    nth += 1
    yield* limits.fill
    last = yield* limits.attempt({ tried: "Save an edit when full, the reserve gone", run: edit(nth) })
  } while (nth <= mostEditsUntilFull && Outcome.guards.Done(last))
  return { nth, last }
})

const play = Effect.fnUntraced(function* (
  input: Walk & { readonly items: number; readonly release: Effect.Effect<void> }
): Effect.fn.Return<ReadonlyArray<Attempt>, JourneyFailed | StepThrew> {
  const { items, release, session } = input
  yield* required({ session, ask: Ask.cases.Choose.make({}) })
  const limits = yield* limited(input)
  const { attempt, attempts, fill, unlimited } = limits
  const edit = (nth: number) => asked({ session, ask: Ask.cases.Edit.make({ nth }) })
  const copied = items > 0

  if (copied) yield* attempt({ tried: "Copy the inventory", run: copyHolds({ session, items }) })
  yield* attempt({ tried: "Save an edit with room", run: edit(0) })
  yield* fill
  yield* attempt({ tried: "Save an edit when full", run: edit(1) })
  if (copied) {
    yield* unlimited
    yield* release
    yield* attempt({ tried: "Copy a changed inventory after the rescue", run: copyHolds({ session, items: 0 }) })
  }
  const { last, nth } = yield* editUntilRefused({ limits, edit })
  yield* attempt({ tried: "Read the draft when full, the reserve gone", run: lookAt(session) })
  yield* reloaded(input)
  yield* attempt({ tried: "Read the draft when full, after a reload", run: lookAt(session) })
  yield* unlimited
  if (Outcome.guards.Refused(last)) yield* attempt({ tried: "Save the refused edit again with room", run: edit(nth) })
  // Every edit was saved, so none is left to try again. The record says that the walk stopped there.
  else yield* attempt({ tried: `Stop after ${nth - 1} saved edits, none refused`, run: Effect.succeed(last) })
  return MutableRef.get(attempts)
})

/**
 * What is stored when the disk is full: edits of the clean sample beside a copy of so many items, or a first file of so
 * many rows. With no items the page offers no feed.
 *
 * @category models
 */
export type SpaceWalk = Data.TaggedEnum<{
  readonly Edits: { readonly items: number }
  readonly FirstFile: { readonly rows: number }
}>
export const SpaceWalk = Data.taggedEnum<SpaceWalk>()

/**
 * Make the disk full and record what each thing does then.
 *
 * @category programs
 */
export const spaceReading = Effect.fn("OfflineMeasure.spaceReading")(function* (
  walk: SpaceWalk
): Effect.fn.Return<
  SpaceReading,
  BrowserMissing | JourneyFailed | StepThrew | ToolUnstarted,
  App | Digest.Digest | FileSystem.FileSystem | Journey | Scope.Scope
> {
  const machine = yield* conditions
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const folder = yield* measureFolder
  const { items, rows } = SpaceWalk.$match(walk, {
    Edits: (edits) => ({ items: edits.items, rows: O.none<number>() }),
    FirstFile: (first) => ({ items: 0, rows: O.some(first.rows) })
  })
  const path = O.match(rows, {
    onNone: () => app.file("public/samples/items_clean.csv"),
    onSome: () => `${folder}/measured.csv`
  })
  if (O.isSome(rows)) {
    const bytes = yield* syntheticFile({
      kind: "Csv",
      rows: rows.value,
      full: false,
      columns: O.none(),
      filled: false
    }).pipe(JourneyFailed.mapError())
    yield* fs.writeFile(path, bytes).pipe(JourneyFailed.mapError())
  }
  const inventory = yield* syntheticInventory({ count: items, matching: false }).pipe(JourneyFailed.mapError())
  const origin = yield* measureSite({ folder, inventory })
  const profile = yield* measureProfile({ folder, origin })
  const session = yield* opened({ profile, path })
  yield* required({ session, ask: Ask.cases.Enroll.make({ feed: items > 0 }) })
  yield* required({ session, ask: Ask.cases.Open.make({}) })
  yield* listenForAborts(session)
  const attempts = yield* SpaceWalk.$match(walk, {
    Edits: () => play({ session, origin, path, items, release: inventory.release }),
    FirstFile: () => saveFile({ session, origin, path })
  })
  yield* session.close
  const reopened = yield* opened({ profile, path })
  const before = yield* storedBytes(reopened)
  const outcome = yield* asked({ session: reopened, ask: Ask.cases.Open.make({}) })
  const after = yield* storedBytes(reopened)
  yield* reopened.close
  const last = Attempt.make({
    tried: "Read the draft in a new browser",
    limit: O.none(),
    before,
    after,
    outcome,
    aborted: []
  })
  const conditionsThen = yield* machine(session.version)
  return SpaceReading.make({ items, rows, conditions: conditionsThen, attempts: A.append(attempts, last) })
}, Effect.scoped)
