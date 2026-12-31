/**
 * What the page says once the browser has cleared a part of what it kept, or all of it, while nobody was looking.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"

import type { CDPSession, Page } from "playwright-core"

import { whichSheetHeading } from "@inventory/catalog-web/Upload/SheetsToPick.data"

import { chooseNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import { skuOf } from "../OfflineMeasure/SyntheticFile.rules.ts"
import { privateCounts } from "./OfflineAccess.task.ts"
import type { Profile } from "./OfflineBrowser.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { press, savedChoices, screen, selectFile, visible } from "./OfflineScreens.task.ts"
import { madeCsv, twoSheets } from "./ReadinessFiles.task.ts"
import type { Failure, ReadinessStand, Reading } from "./ReadinessStand.task.ts"
import {
  alone,
  databases,
  keepsNothing,
  keptParts,
  onlyEntry,
  openedCold,
  preparedFor,
  saveFile,
  savedOffline,
  unchanged,
  wholeDraft
} from "./ReadinessStand.task.ts"
import { step } from "./Sample.task.ts"
import { chosenOffline, opened, people, reviewAddress, sharedDraft, typeQuantity } from "./SharingScreens.task.ts"

const clearedHeading = "Your browser cleared this draft"

interface Emptying {
  readonly cdp: CDPSession
  readonly page: Page
  readonly origin: string
}

/** Opens a closed browser on a page of the site that runs none of the app, clears something and closes it again. */
const whileClosed = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly clear: (browser: Emptying) => Effect.Effect<void, Failure>
  }): Effect.fn.Return<void, Failure, Scope.Scope> {
    const { origin } = stand.run
    const { close, context, page } = yield* opened(stand)({ profile: input.profile, offline: false })
    yield* step(() => page.goto(origin + "/robots.txt"))
    const cdp = yield* step(() => context.newCDPSession(page))
    yield* input.clear({ cdp, page, origin })
    yield* close
  })

/** Clears the files this browser keeps to read again, and nothing else. */
const clearFiles = Effect.fnUntraced(function* ({ cdp, origin, page }: Emptying): Effect.fn.Return<void, Failure> {
  const before = yield* privateCounts(page)
  yield* step(() => cdp.send("IndexedDB.enable"))
  yield* step(() =>
    cdp.send("IndexedDB.clearObjectStore", {
      securityOrigin: origin,
      databaseName: "saved-progress",
      objectStoreName: "files"
    })
  )
  const after = yield* privateCounts(page)
  yield* ensure(`Clearing the files alone left ${after.files} of ${before.files}.`)(
    before.files === 1 && after.files === 0 && after.databases === before.databases && after.enrolled === 1
  )
})

/** Clears the database of the draft, and nothing else. */
const clearDatabase = Effect.fnUntraced(function* ({ cdp, origin, page }: Emptying): Effect.fn.Return<void, Failure> {
  const { enrollment } = yield* onlyEntry(page)
  const databaseName = "/pglite/private-csv-" + enrollment.scope
  const before = yield* databases(page)
  yield* step(() => cdp.send("IndexedDB.enable"))
  yield* step(() => cdp.send("IndexedDB.deleteDatabase", { securityOrigin: origin, databaseName }))
  const after = yield* databases(page)
  yield* ensure("The draft's database was not there, or it is there still.")(
    A.contains(before, databaseName) && !A.contains(after, databaseName)
  )
})

const clearAll = Effect.fnUntraced(function* ({ cdp, origin, page }: Emptying): Effect.fn.Return<void, Failure> {
  const { databases, record, shells, workers } = yield* keptParts(page)
  yield* ensure("A prepared browser kept nothing to clear.")(record > 0 && shells > 0 && databases > 0 && workers > 0)
  yield* step(() => cdp.send("Storage.clearDataForOrigin", { origin, storageTypes: "all" }))
  yield* keepsNothing(page)("A cleared browser")
})

/** Clears the kept file, then the database, of a draft that only this browser has. */
const draftOfItsOwn = Effect.fn("journey.readiness.draftOfItsOwn")(function* (
  shared: ReadinessStand
): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
  const stand = alone(shared)
  const { run } = stand
  const file = yield* madeCsv(run)({ name: "cleared-alone.csv", rows: 60 })
  const profile = yield* preparedFor(stand)("10-cleared")
  const first = yield* savedOffline(stand)({ profile, path: file.path })
  yield* typeQuantity(first.page)({ sku: skuOf(0), value: "700" })
  yield* visible(first.page)(savedChoices(1))
  const saved = yield* wholeDraft(first.page)(file)
  yield* first.close

  yield* whileClosed(stand)({ profile, clear: clearFiles })
  const kept = yield* openedCold(stand)({ profile, words: savedChoices(1) })
  yield* unchanged(kept.page)(saved)
  yield* kept.close

  yield* whileClosed(stand)({ profile, clear: clearDatabase })
  const { close, page } = yield* openedCold(stand)({ profile, words: clearedHeading })
  yield* visible(page)(
    `The work on “${file.name}” is no longer on this device. The server has no copy of work that was not shared.`
  )
  yield* visible(page)("Choose the original file to start again.")
  yield* screen(run)(page)("10-cleared-draft")
  yield* press(page)("I understand")
  yield* visible(page)(chooseNote)
  yield* saveFile(page)(file)
  yield* wholeDraft(page)(file)
  yield* close
})

/** Clears the database of a draft that was shared. The page leads to the import online. */
const draftThatWasShared = Effect.fn("journey.readiness.draftThatWasShared")(function* (
  stand: ReadinessStand
): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
  const { run } = stand
  const fileName = "cleared-shared.csv"
  const { address, profile, session } = yield* sharedDraft(stand)({
    member: people.marcus,
    name: "11-shared",
    fileName
  })
  yield* session.close
  yield* whileClosed(stand)({ profile, clear: clearDatabase })
  const { close, page, reconnect } = yield* openedCold(stand)({ profile, words: clearedHeading })
  yield* visible(page)(`The work on “${fileName}” is no longer on this device.`)
  yield* visible(page)(
    "The online import had what was shared when this browser last heard of it. It may have been removed since. The server has no copy of a change that was not shared."
  )
  const link = yield* reviewAddress(page)
  yield* ensure("The page leads to another import than the one the draft became.")(link === address)
  yield* screen(run)(page)("11-cleared-shared-draft")
  yield* reconnect
  yield* step(() => page.getByRole("link", { name: "Open the online Review", exact: true }).click())
  yield* step(() => page.waitForURL(address))
  yield* visible(page)("Review " + fileName)
  yield* screen(run)(page)("11-online-review")
  yield* close
})

/** Clears the kept file of a workbook whose sheet was not chosen yet, then everything the site keeps. */
const nothingToRead = Effect.fn("journey.readiness.nothingToRead")(function* (
  shared: ReadinessStand
): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
  const stand = alone(shared)
  const { run } = stand
  const file = yield* twoSheets(run)("cleared-sheets.xlsx")
  const profile = yield* preparedFor(stand)("12-sheets")
  const asked = yield* chosenOffline(stand)({ profile, path: file.path })
  yield* visible(asked.page)(whichSheetHeading)
  yield* asked.close
  yield* whileClosed(stand)({ profile, clear: clearFiles })
  const { close, page } = yield* openedCold(stand)({
    profile,
    words: "The browser cleared your file before it was read. Choose it again."
  })
  yield* screen(run)(page)("12-cleared-file")
  yield* selectFile(page)(file.path)
  yield* visible(page)(whichSheetHeading)
  yield* close

  yield* whileClosed(stand)({ profile, clear: clearAll })
  const empty = yield* opened(stand)({ profile, offline: true })
  const reached = yield* Effect.result(empty.navigate)
  yield* ensure("An emptied browser still opened the page without a connection.")(Result.isFailure(reached))
  yield* empty.reconnect
  yield* empty.navigate
  yield* visible(empty.page)("This browser is not prepared for offline import.")
  yield* screen(run)(empty.page)("13-cleared-all")
  yield* empty.close
})

/**
 * Clear the kept file, the database and everything, and read what the page then says and where it leads.
 *
 * @category programs
 */
export const clearedStorage = Effect.fn("journey.readiness.clearedStorage")(function* (
  stand: ReadinessStand
): Effect.fn.Return<Reading, Failure, FileSystem.FileSystem | Scope.Scope> {
  yield* draftOfItsOwn(stand)
  yield* draftThatWasShared(stand)
  yield* nothingToRead(stand)
  return { cleared: 5 }
})
