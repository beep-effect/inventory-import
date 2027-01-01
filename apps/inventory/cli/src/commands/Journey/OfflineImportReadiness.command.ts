/**
 * What a prepared browser does with real files, a full disk, cleared storage, another version of the app and an
 * interrupted first save. All of it is local and synthetic.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Console from "effect/Console"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import type * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Digest from "effect/crypto/Digest"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { App } from "../../App.service.ts"
import { example } from "../../Door.data.ts"
import { copiedInventory } from "../OfflineMeasure/PageSite.task.ts"
import type { BrowserMissing } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import type { Journey } from "./Journey.service.ts"
import { offlineAppAt, offlinePlace } from "./OfflineApp.task.ts"
import { offlineProfile } from "./OfflineBrowser.task.ts"
import { builtBefore, builtOffline } from "./OfflineBuild.task.ts"
import { beginRehearsal, rehearsalFailures } from "./OfflineRehearsal.task.ts"
import { clearedStorage } from "./ReadinessCleared.task.ts"
import type { Asked } from "./ReadinessOffer.task.ts"
import { offerOff, offerOn } from "./ReadinessOffer.task.ts"
import { closedWhileSaving, ownerChanged } from "./ReadinessOwner.task.ts"
import { realFiles, refusals, sheetQuestion, storedCount } from "./ReadinessRead.task.ts"
import { fullDisk, refusedFirstSave } from "./ReadinessSpace.task.ts"
import type { Drill, Failure, ReadinessStand, Reading } from "./ReadinessStand.task.ts"
import type { Kept } from "./ReadinessUpgrade.task.ts"
import { finishedWhileOff, openedByNewer, refusedByOlder, savedByOlder } from "./ReadinessUpgrade.task.ts"
import { colleague, confirmCounter, people } from "./SharingScreens.task.ts"
import type { ReadStore } from "./SharingStore.task.ts"

const name = "offline-import-readiness"

/** One drill's line of the record. A drill that failed ends the run, and its line says so. */
interface Played {
  readonly drill: string
  readonly verdict: "FAIL" | "PASS"
  readonly seconds: number
  readonly reading: Reading
}

/** How long one drill may take, so that a run always ends. The longest one takes about four minutes. */
const drillLimit = "10 minutes"

/** The kind of a failure. Its words can hold typed text. */
const whyOf = (cause: Cause.Cause<Failure>) =>
  cause.pipe(Cause.findErrorOption, O.match({ onNone: () => "Defect", onSome: ({ _tag }) => _tag }))

/** Plays drills one at a time and keeps what each left in the run's folder, also where a later one fails. */
const recorder = Effect.fnUntraced(function* (input: {
  readonly folder: string
  readonly mark: ReadinessStand["run"]["mark"]
}): Effect.fn.Return<
  {
    readonly play: (drill: string) => (steps: Drill<Reading>) => Effect.Effect<void, Failure, FileSystem.FileSystem>
    readonly played: Effect.Effect<ReadonlyArray<Played>>
  },
  never,
  FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const lines = yield* Ref.make<ReadonlyArray<Played>>([])
  const keep = Effect.fnUntraced(function* (line: Played): Effect.fn.Return<void, JourneyFailed> {
    const all = yield* Ref.updateAndGet(lines, A.append(line))
    yield* fs
      .writeFileString(input.folder + "/drills.json", Formatter.formatJson(all, { space: 2 }))
      .pipe(JourneyFailed.mapError())
    yield* input.mark(`${line.drill}: ${line.verdict} after ${line.seconds} seconds`)
  })
  const play = (drill: string) =>
    Effect.fnUntraced(function* (steps: Drill<Reading>): Effect.fn.Return<void, Failure, FileSystem.FileSystem> {
      const begun = yield* Clock.currentTimeMillis
      const since = Clock.currentTimeMillis.pipe(Effect.map((now) => Math.round((now - begun) / 1000)))
      const reading = yield* Effect.scoped(steps).pipe(
        Effect.timeoutOrElse({
          duration: drillLimit,
          orElse: () => Effect.fail(JourneyFailed.make({ message: `${drill} did not end within ${drillLimit}.` }))
        }),
        // A defect is a failed drill too, and says so. Only a run somebody cut off did not fail.
        Effect.tapCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.void
            : since.pipe(
                Effect.flatMap((seconds) =>
                  keep({ drill, verdict: "FAIL", seconds, reading: { reason: whyOf(cause) } })
                )
              )
        )
      )
      yield* keep({ drill, verdict: "PASS", seconds: yield* since, reading })
    })
  return { play, played: Ref.get(lines) }
})

/** For a drill that has nothing to count. */
const none = Effect.as<Reading>({})

/** The drills on reading a file, which the drills on recovery do not need. */
const reads = Effect.fnUntraced(function* (input: {
  readonly stand: ReadinessStand
  readonly play: Effect.Success<ReturnType<typeof recorder>>["play"]
}): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
  const { play, stand } = input
  const { page: dana } = yield* colleague(stand)(people.dana)
  yield* play("Real files")(realFiles(stand)(dana))
  yield* play("Sheet question")(sheetQuestion(stand))
  yield* play("Refused files")(refusals(stand))
})

const play = Effect.fnUntraced(function* ({
  recovery
}: {
  readonly recovery: boolean
}): Effect.fn.Return<
  void,
  BrowserMissing | Failure,
  | App
  | ChildProcessSpawner.ChildProcessSpawner
  | Digest.Digest
  | FileSystem.FileSystem
  | HttpClient.HttpClient
  | Journey
  | Path.Path
  | Scope.Scope
  | Stdio.Stdio
> {
  const begun = yield* Clock.currentTimeMillis
  const app = yield* App
  const { executablePath, folder, mark, publish } = yield* beginRehearsal(name)
  const built = yield* builtOffline({ otherVersions: false }).pipe(JourneyFailed.mapError())
  const before = yield* builtBefore.pipe(JourneyFailed.mapError())
  const inventory = yield* copiedInventory(storedCount)
  const place = yield* offlinePlace
  yield* mark("The app is built")
  const origin = `http://127.0.0.1:${place.port}`
  const clean = app.file("public/samples/items_clean.csv")
  const counter = yield* confirmCounter
  const computers = yield* Ref.make(0)
  // A computer of its own for each profile, at an address reserved for documentation.
  const profile = (unshared: boolean) =>
    Ref.updateAndGet(computers, Num.increment).pipe(
      Effect.flatMap((nth) =>
        offlineProfile({ origin, executablePath, feed: true, unshared, address: `192.0.2.${nth}` })
      )
    )
  const stand = (store: ReadStore): ReadinessStand => ({
    ...counter,
    run: { origin, folder, mark, clean, renamed: clean },
    store,
    profile: profile(false),
    unshared: profile(true),
    offer: inventory.offer
  })
  const { play, played } = yield* recorder({ folder, mark })
  // One start of the site in either version. It ends before the next one starts, and its records stay.
  const started = (input: {
    readonly version: typeof built
    readonly offered: boolean
    readonly drills: (here: ReadinessStand) => Effect.Effect<void, Failure, FileSystem.FileSystem | Scope.Scope>
  }) =>
    offlineAppAt({ feed: O.some(inventory.feed), offered: input.offered, place }).pipe(
      Effect.provideContext(input.version),
      Effect.flatMap(({ read }) => input.drills(stand(read))),
      Effect.scoped
    )
  const traveller = yield* profile(false)
  const browsers = { prepared: yield* profile(false), never: yield* profile(false) }
  const kept = yield* Deferred.make<Kept>()
  const asked = yield* Deferred.make<Asked>()
  yield* started({
    version: before,
    offered: true,
    drills: (here) =>
      play("Saved by the older version")(
        savedByOlder(here)(traveller).pipe(
          Effect.tap((draft) => Deferred.succeed(kept, draft)),
          Effect.map(({ saved: { record } }) => ({ pending: record.pending.length, redo: record.redo.length }))
        )
      )
  })
  yield* started({
    version: built,
    offered: true,
    drills: Effect.fnUntraced(function* (here): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
      yield* play("Opened by the newer version")(kept.pipe(Deferred.await, Effect.flatMap(openedByNewer(here)), none))
      yield* play("Offer on")(
        offerOn(here)(browsers).pipe(
          Effect.flatMap((sent) => Deferred.succeed(asked, sent)),
          none
        )
      )
      if (!recovery) yield* reads({ stand: here, play })
      yield* play("Full disk")(fullDisk(here))
      yield* play("Refused first save")(refusedFirstSave(here))
      yield* play("Cleared storage")(clearedStorage(here))
      yield* play("Closed while saving")(closedWhileSaving(here))
      yield* play("Owner changed")(ownerChanged(here))
    })
  })
  yield* started({
    version: before,
    offered: true,
    drills: (here) =>
      play("Refused by the older version")(kept.pipe(Deferred.await, Effect.flatMap(refusedByOlder(here)), none))
  })
  yield* started({
    version: built,
    offered: false,
    drills: Effect.fnUntraced(function* (here): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
      yield* play("Finished while the offer is off")(
        kept.pipe(Deferred.await, Effect.flatMap(finishedWhileOff(here)), none)
      )
      yield* play("Offer off")(
        asked.pipe(
          Deferred.await,
          Effect.flatMap((sent) => offerOff(here)({ ...browsers, asked: sent })),
          none
        )
      )
    })
  })
  const seconds = Math.round(((yield* Clock.currentTimeMillis) - begun) / 1000)
  const drills = yield* played
  const record = { verdict: "PASS", recovery, seconds, drills }
  const report = `Offline import readiness, ${drills.length} drills in ${seconds} seconds.`
  yield* publish({ record, report })
  yield* Console.log("PASS  " + report)
})

const recovery = Flag.Boolean("recovery").pipe(
  Flag.withDescription("Leave out the drills on reading a file: play those on storage, versions and ownership alone"),
  Flag.withDefault(false)
)

/**
 * Prove the offline import against files, storage and versions that go wrong.
 *
 * @category commands
 */
export const offlineImportReadinessCommand = Command.make(name, { recovery }, (options) =>
  play(options).pipe(Effect.scoped, Effect.catchTags(rehearsalFailures(name)))
).pipe(
  Command.provide(Digest.layerWebCrypto),
  Command.withDescription("Offline files, a full disk, cleared storage, another version and an interrupted first save"),
  example({ words: "", does: "Builds the app twice, plays every drill in fresh Chromium profiles and records the run" })
)
