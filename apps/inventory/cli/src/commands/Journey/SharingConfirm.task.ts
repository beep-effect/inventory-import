/**
 * An import that was shared from an offline page is confirmed, by the member and by a colleague. The page shows the
 * stored Result, lets its copy go after that, and takes a second file.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Page } from "playwright-core"

import { copyGoneNote, deliveryWords, fileChoiceNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import { changeCost, importOne } from "./ComparisonScreens.task.ts"
import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { privateCounts } from "./OfflineAccess.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { cold, screen, selectFile, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"
import { decisionsAnswered, imported, openReview, takenBack } from "./SharingColleague.task.ts"
import { about, breakEvery } from "./SharingFaults.task.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import {
  allArrived,
  anotherTab,
  choiceSays,
  chosenOffline,
  opened,
  people,
  preparedProfile,
  reviewAddress,
  sampleCopy,
  sharedDraft,
  typeQuantity
} from "./SharingScreens.task.ts"
import { fileShows, inventoryOf } from "./SharingStore.task.ts"

type Failure = JourneyFailed | StepThrew

const example = "org_prairie"

const noCopy = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, Failure> {
  const { files } = yield* privateCounts(page)
  yield* ensure(`The copy left ${files} files on this device.`)(files === 0)
})

/**
 * A stored cost changes after the file was chosen. The member settles it in the online Review and confirms. The copy
 * goes once the Result was read, stays gone, and a second file starts.
 *
 * @category programs
 */
export const ownConfirm = (stand: SharingStand) =>
  Effect.fn("journey.sharing.ownConfirm")(function* (
    dana: Page
  ): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { run, store } = stand
    const fileName = "own-confirm.csv"
    yield* importOne(run)(dana)({ name: "stored-item", sku: "SHH-9574", cost: O.none() })
    const profile = yield* preparedProfile(stand)({ member: people.marcus, name: "30-own" })
    const path = yield* sampleCopy(run)({ name: fileName })
    const session = yield* chosenOffline(stand)({ profile, path })
    const { page, context } = session
    yield* typeQuantity(page)({ sku: "GZN-1338", value: "290" })
    yield* visible(page)("Saved on this device · Pending actions 1")
    yield* changeCost(run)(dana)("13.45")
    const before = yield* inventoryOf(store)(example)
    const confirms = yield* stand.confirms
    yield* session.reconnect
    yield* allArrived(page)(1)
    const review = yield* anotherTab(stand)(context)
    yield* openReview(review)({ address: yield* reviewAddress(page), fileName })
    yield* visible(review)("Unit cost is “$13.45” in Items, “$12.33” in this file")
    yield* visible(review)("Needs a decision 1")
    yield* screen(run)(review)("31-both-costs")
    yield* step(() =>
      review
        .getByRole("button", { name: /^Needs a decision/ })
        .first()
        .click()
    )
    yield* step(() =>
      review
        .getByRole("button", { name: /Keep or replace/ })
        .first()
        .click()
    )
    yield* step(() =>
      review
        .locator("[role=menuitem],[role=option],[role=dialog] button,[role=radio],[role=menuitemradio]")
        .filter({ hasText: /Replace/ })
        .first()
        .click()
    )
    yield* step(() => review.getByRole("button", { name: "Import 25 items", exact: true }).waitFor())
    yield* fileShows(store)({ fileName, what: "The settled cost", enough: ({ edits }) => edits === 2 })
    yield* decisionsAnswered(review)
    yield* session.close
    const again = yield* opened(stand)({ profile, offline: false })
    yield* again.navigate
    yield* allArrived(again.page)(1)
    const unchanged = yield* inventoryOf(store)(example)
    yield* ensure("Sharing, settling or reopening the draft changed the inventory or sent a Confirm.")(
      before === unchanged && confirms === (yield* stand.confirms)
    )
    const online = yield* anotherTab(stand)(again.context)
    yield* openReview(online)({ address: yield* reviewAddress(again.page), fileName })
    yield* imported(stand)(online)({ fileName, button: "Import 25 items", parts: "Imported 24 + Updated 1" })
    yield* screen(run)(online)("32-online-result")
    yield* visible(again.page)(copyGoneNote)
    yield* screen(run)(again.page)("33-own-result")
    yield* fileShows(store)({ fileName, what: "A confirmed import", enough: ({ items }) => items === 24 })
    const after = yield* inventoryOf(store)(example)
    yield* ensure("Import did not put the file's cost in place of the stored one.")(
      Str.includes("13.45")(before) && !Str.includes("13.45")(after)
    )
    yield* noCopy(again.page)
    const twin = yield* anotherTab(stand)(again.context)
    yield* step(() => twin.goto(run.origin + "/offline-import/"))
    yield* visible(twin)("Choose a synthetic CSV")
    yield* noCopy(twin)
    yield* again.close
    const off = yield* opened(stand)({ profile, offline: true })
    yield* cold(off)("Choose a synthetic CSV")
    yield* visible(off.page)(fileChoiceNote)
    const second = yield* sampleCopy(run)({ name: "second-file.csv" })
    yield* selectFile(off.page)(second)
    yield* visible(off.page)("Saved on this device · Pending actions 0")
    yield* screen(run)(off.page)("34-second-file")
    yield* off.close
  })

/**
 * A colleague confirms while the offline page stays open and untouched, with one choice uncertain and one waiting. The
 * page must read the stored Result by itself, and name first what the import lacks.
 *
 * @category programs
 */
export const colleagueConfirms = (stand: SharingStand) =>
  Effect.fn("journey.sharing.colleagueConfirms")(function* (
    dana: Page
  ): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { run, store } = stand
    const fileName = "colleague-first.csv"
    const { session, address } = yield* sharedDraft(stand)({
      member: people.marcus,
      name: "40-colleague",
      fileName
    })
    const { page, context } = session
    const fault = yield* breakEvery(context)({ purpose: "Edit", mishap: "Dropped", about: about("290") })
    yield* typeQuantity(page)({ sku: "GZN-1338", value: "290" })
    yield* choiceSays(page)({ choice: "Quantity on hand, row 3: 290", word: deliveryWords.Sent.word })
    yield* typeQuantity(page)({ sku: "ZMQ-7740", value: "1000" })
    yield* choiceSays(page)({ choice: "Quantity on hand, row 5: 1000", word: deliveryWords.Unsent.word })
    yield* openReview(dana)({ address, fileName })
    yield* imported(stand)(dana)({ fileName, button: "Import 25 items", parts: "Imported 25" })
    yield* fileShows(store)({ fileName, what: "A colleague's Confirm", enough: ({ items }) => items === 25 })
    // Nobody touches the offline page from here on.
    const result = page.getByRole("region", { name: "Result of the shared import", exact: true })
    yield* step(() => result.waitFor())
    yield* visible(page)(/This import lacks 2 choices or undos made on this device/)
    yield* visible(page)("The copy stays on this device until the import has answered every choice.")
    yield* screen(run)(page)("41-colleague-first")
    yield* fault.end
    yield* visible(page)(copyGoneNote)
    yield* visible(page)(/This import lacks 2 choices or undos made on this device/)
    yield* screen(run)(page)("42-copy-gone")
    yield* step(() => page.reload())
    yield* visible(page)("Choose a synthetic CSV")
    yield* noCopy(page)
    yield* session.close
    yield* takenBack(stand)(dana)(fileName)
  })
