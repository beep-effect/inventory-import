/**
 * Choices of a shared draft that the import does not have yet: uncertain, waiting, held against a colleague's decision
 * and refused. Each keeps the online Import from doing anything, and says why.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Page } from "playwright-core"

import { deliveryWords } from "../../../../src/web/Offline/SharedWords.data.ts"
import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import type { Session } from "./OfflineBrowser.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { press, screen } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"
import { importRefused, leaveOut, openReview, putBack } from "./SharingColleague.task.ts"
import { about, breakEvery, deliver } from "./SharingFaults.task.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import {
  allArrived,
  anotherTab,
  choiceSays,
  comesToSay,
  people,
  reopenedOffline,
  sharedDraft,
  typeQuantity
} from "./SharingScreens.task.ts"
import { decided, fileShows, sharedFile } from "./SharingStore.task.ts"

type Failure = JourneyFailed | StepThrew

const fileName = "blocked.csv"

/** The pages one drill works with: the member's offline page, their online Review and the colleague's. */
interface Pages {
  readonly session: Session
  readonly review: Page
  readonly dana: Page
}

const uncertain = (stand: SharingStand) =>
  Effect.fnUntraced(function* ({ session, review }: Pages): Effect.fn.Return<void, Failure> {
    const { page, context } = session
    const { run } = stand
    const fault = yield* breakEvery(context)({ purpose: "Edit", mishap: "Dropped", about: about("1000") })
    yield* typeQuantity(page)({ sku: "ZMQ-7740", value: "1000" })
    yield* fault.met
    yield* typeQuantity(page)({ sku: "GZN-1338", value: "290" })
    yield* choiceSays(page)({ choice: "Quantity on hand, row 5: 1000", word: deliveryWords.Sent.word })
    yield* choiceSays(page)({ choice: "Quantity on hand, row 3: 290", word: deliveryWords.Unsent.word })
    yield* screen(run)(page)("20-uncertain")
    yield* importRefused(stand)(review)({ button: "Import 25 items", choices: "2 choices or undos", settle: "them" })
    yield* screen(run)(review)("20-import-refused")
    yield* fault.end
    yield* allArrived(page)(3)
  })

const refused = (stand: SharingStand) =>
  Effect.fnUntraced(function* ({ session, review, dana }: Pages): Effect.fn.Return<void, Failure> {
    const { page, context } = session
    const { run, store } = stand
    const choice = "Quantity on hand, row 2: 3900"
    const fault = yield* breakEvery(context)({ purpose: "Edit", mishap: "Held", about: about("3900") })
    yield* typeQuantity(page)({ sku: "SHH-9574", value: "3900" })
    const copy = yield* fault.met
    yield* leaveOut(dana)("Oak Foam Insert")
    yield* fileShows(store)({
      fileName,
      what: "A row a colleague left out",
      enough: (file) => file.edits === 4
    })
    yield* fault.end
    const line = yield* choiceSays(page)({ choice, word: deliveryWords.Refused.word })
    yield* ensure(`The refused choice gives no reason: ${line}`)(
      Str.includes("Someone decided this row before this arrived.")(line)
    )
    yield* screen(run)(page)("21-refused")
    yield* importRefused(stand)(review)({ button: "Import 24, skip 1", choices: "1 choice or undo", settle: "it" })
    yield* press(page)("Undo")
    yield* choiceSays(page)({ choice, word: deliveryWords.Cancelled.word })
    // The row is open again, so only the withdrawal can keep the late copy out.
    yield* putBack(dana)("Oak Foam Insert")
    const before = yield* fileShows(store)({
      fileName,
      what: "A row a colleague put back",
      enough: (file) => file.edits === 5
    })
    const late = yield* deliver(context)(copy)
    yield* ensure(`The late copy of a choice that was given up was answered ${late.status} ${late.text}`)(
      Str.includes('"_tag":"WithdrawnSince"')(late.text)
    )
    const after = yield* sharedFile(store)(fileName)
    yield* ensure("A refused choice that was given up reached the import late.")(
      after.edits === before.edits && !decided({ file: after, row: "row-2", text: "3900" })
    )
  })

const heldBack = (stand: SharingStand) =>
  Effect.fnUntraced(function* ({ session, review, dana }: Pages): Effect.fn.Return<void, Failure> {
    const { page } = session
    const { run, store } = stand
    yield* reopenedOffline(session)
    yield* typeQuantity(page)({ sku: "GZN-1338", value: "311" })
    const choice = "Quantity on hand, row 3: 311"
    yield* choiceSays(page)({ choice, word: deliveryWords.Unsent.word })
    yield* step(() => dana.reload())
    yield* leaveOut(dana)("Poly Label Roll")
    yield* fileShows(store)({ fileName, what: "A second row left out", enough: (file) => file.edits === 6 })
    yield* session.reconnect
    const line = yield* choiceSays(page)({ choice, word: "Needs a decision" })
    yield* ensure(`The held choice does not name both values: ${line}`)(
      Str.includes("Dana Whitfield decided this row in the import. The import reads 290. Yours reads 311.")(line)
    )
    yield* screen(run)(page)("22-held")
    yield* importRefused(stand)(review)({ button: "Import 24, skip 1", choices: "1 choice or undo", settle: "it" })
    yield* step(() => page.getByRole("button", { name: /^Use mine for Quantity on hand, row 3: 311/ }).click())
    yield* choiceSays(page)({ choice, word: deliveryWords.Accepted.word })
    yield* fileShows(store)({
      fileName,
      what: "The value the member kept",
      enough: (file) => decided({ file, row: "row-3", text: '"311"' })
    })
    yield* comesToSay(page)("Saved on this device · Every choice has its answer")
  })

/**
 * Leave a choice uncertain, then refused, then held. Import must do nothing and say why each time, and a refused choice
 * that was given up must not arrive later.
 *
 * @category programs
 */
export const blockedImport = (stand: SharingStand) =>
  Effect.fn("journey.sharing.blockedImport")(function* (
    dana: Page
  ): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { session, address } = yield* sharedDraft(stand)({ member: people.marcus, name: "20-blocked", fileName })
    const review = yield* anotherTab(stand)(session.context)
    yield* openReview(review)({ address, fileName })
    yield* openReview(dana)({ address, fileName })
    const pages = { session, review, dana }
    yield* uncertain(stand)(pages)
    yield* refused(stand)(pages)
    yield* heldBack(stand)(pages)
    const { items } = yield* sharedFile(stand.store)(fileName)
    yield* ensure("An import that was refused stored items.")(items === 0)
    yield* session.close
  })
