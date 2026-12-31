/**
 * Requests of a shared draft that reach the site after the device gave them up: a begin once, and a choice and its
 * withdrawal in both orders.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Page } from "playwright-core"

import { deliveryWords } from "../../../../src/web/Offline/SharedWords.data.ts"
import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import type { Profile, Session } from "./OfflineBrowser.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { prepare, press, screen, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"
import type { Copy } from "./SharingFaults.task.ts"
import { about, breakEvery, deliver } from "./SharingFaults.task.ts"
import { lostFile } from "./SharingLost.task.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import {
  choiceSays,
  chosenOffline,
  people,
  preparedProfile,
  readsQuantity,
  sampleCopy,
  sharedFrom,
  typeQuantity
} from "./SharingScreens.task.ts"
import { decided, fileShows, oneImport } from "./SharingStore.task.ts"

type Failure = JourneyFailed | StepThrew

const begun = "late-begin.csv"
const fileName = "late-choices.csv"

// The person turns offline access off while the begin is still under way. It then arrives as an upload that nobody
// finishes and nobody sees.
const lateBegin = (stand: SharingStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly dana: Page
  }): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { run, store } = stand
    const { profile, dana } = input
    const path = yield* sampleCopy(run)({ name: begun })
    const session = yield* chosenOffline(stand)({ profile, path })
    const { page, context } = session
    yield* visible(page)("Saved on this device · Pending actions 0")
    const fault = yield* breakEvery(context)({ purpose: "Begin", mishap: "Dropped" })
    yield* session.reconnect
    const copy = yield* fault.met
    yield* press(page)("Turn off offline access")
    yield* press(page)("Remove offline work")
    yield* visible(page)("This browser is not prepared for offline import.")
    yield* fault.end
    const answer = yield* deliver(context)(copy)
    yield* ensure(`The late begin was answered ${answer.status}.`)(answer.status === 200)
    yield* fileShows(store)({
      fileName: begun,
      what: "A begin that arrived late",
      enough: ({ uploads, pieces, drafts }) => uploads === 1 && pieces === 0 && A.isReadonlyArrayEmpty(drafts)
    })
    yield* step(() => dana.goto(run.origin + "/import"))
    // The file shared before stands in the list, so the list has been read when the other one is missed.
    yield* visible(dana)(lostFile)
    yield* ensure("A colleague sees an upload whose device gave it up.")(
      (yield* step(() => dana.getByText(begun).count())) === 0
    )
    yield* prepare(run)({ page, member: people.marcus, name: "10-again", signedIn: true })
    yield* session.close
    yield* run.mark("A late begin became no import")
  })

/** A choice the person took back while neither its edit nor its withdrawal had reached the site. */
interface GivenUp {
  readonly choice: Copy
  readonly undo: Copy
  /** Let the page's own requests through again. */
  readonly release: Effect.Effect<void, StepThrew>
}

/** Type a quantity whose requests never arrive, and undo it. */
const givenUp = (session: Session) =>
  Effect.fnUntraced(function* (input: {
    readonly sku: string
    readonly value: string
    readonly label: string
  }): Effect.fn.Return<GivenUp, Failure> {
    const { page, context } = session
    const edit = yield* breakEvery(context)({ purpose: "Edit", mishap: "Dropped", about: about(input.value) })
    yield* typeQuantity(page)(input)
    const choice = yield* edit.met
    yield* choiceSays(page)({ choice: input.label, word: deliveryWords.Sent.word })
    const withdrawal = yield* breakEvery(context)({ purpose: "Withdraw", mishap: "Dropped" })
    yield* press(page)("Undo")
    const undo = yield* withdrawal.met
    yield* choiceSays(page)({ choice: input.label, word: deliveryWords.Cancelling.word })
    return { choice, undo, release: edit.end.pipe(Effect.andThen(withdrawal.end)) }
  })

/** A late copy, and the word its answer must hold. */
interface Late {
  readonly copy: Copy
  readonly answer: "Success" | "WithdrawnSince"
}

/** Deliver late copies in this order. Each has the answer it must have, and the import holds as many edits as before. */
const changesNothing = (stand: SharingStand) =>
  Effect.fnUntraced(function* (input: {
    readonly session: Session
    readonly late: ReadonlyArray<Late>
    readonly edits: number
    readonly what: string
  }): Effect.fn.Return<void, Failure> {
    const { session, late, edits, what } = input
    for (const { copy, answer } of late) {
      const { status, text } = yield* deliver(session.context)(copy)
      yield* ensure(`${what}: the late request was answered ${status} ${text}`)(
        status === 200 && Str.includes(`"_tag":"${answer}"`)(text)
      )
    }
    yield* fileShows(stand.store)({ fileName, what, enough: (file) => file.edits === edits })
  })

/**
 * Let a begin arrive after the device gave its file up, and a choice and its withdrawal after the person took the choice
 * back. A withdrawal that arrives first keeps the choice out. A choice that arrives first is recorded and undone.
 *
 * @category programs
 */
export const lateArrivals = (stand: SharingStand) =>
  Effect.fn("journey.sharing.lateArrivals")(function* (
    dana: Page
  ): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { run, store } = stand
    const profile = yield* preparedProfile(stand)({ member: people.marcus, name: "10-late" })
    yield* lateBegin(stand)({ profile, dana })
    const session = yield* sharedFrom(stand)({ profile, fileName })
    const { page } = session
    yield* oneImport(store)(fileName)

    // The withdrawal arrives first, late, and the choice after it.
    const gzn = "Quantity on hand, row 3: 290"
    const first = yield* givenUp(session)({ sku: "GZN-1338", value: "290", label: gzn })
    yield* changesNothing(stand)({
      session,
      late: [
        { copy: first.undo, answer: "Success" },
        { copy: first.choice, answer: "WithdrawnSince" }
      ],
      edits: 1,
      what: "A withdrawal before its choice"
    })
    yield* first.release
    yield* choiceSays(page)({ choice: gzn, word: deliveryWords.Cancelled.word })
    yield* changesNothing(stand)({
      session,
      late: [{ copy: first.choice, answer: "WithdrawnSince" }],
      edits: 1,
      what: "A choice after the page said it was undone"
    })
    yield* screen(run)(page)("11-withdrawn")

    // The choice arrives first, and the page's own withdrawal after it.
    const zmq = "Quantity on hand, row 5: 1000"
    const second = yield* givenUp(session)({ sku: "ZMQ-7740", value: "1000", label: zmq })
    yield* deliver(session.context)(second.choice)
    yield* fileShows(store)({
      fileName,
      what: "A choice that arrived before its withdrawal",
      enough: (file) => decided({ file, row: "row-5", text: '"1000"' })
    })
    yield* second.release
    yield* choiceSays(page)({ choice: zmq, word: deliveryWords.TakenBack.word })
    yield* fileShows(store)({
      fileName,
      what: "A choice taken back",
      // The first quantity, the choice, and its undo.
      enough: (file) => file.edits === 3 && !decided({ file, row: "row-5", text: '"1000"' })
    })
    yield* screen(run)(page)("12-taken-back")

    // The person makes the same choice again. The old withdrawal, arriving now, must not touch it.
    yield* typeQuantity(page)({ sku: "ZMQ-7740", value: "1000" })
    yield* choiceSays(page)({ choice: zmq, word: deliveryWords.Accepted.word })
    yield* fileShows(store)({
      fileName,
      what: "A choice made again",
      enough: (file) => decided({ file, row: "row-5", text: '"1000"' })
    })
    yield* changesNothing(stand)({
      session,
      late: [
        { copy: second.undo, answer: "Success" },
        { copy: second.choice, answer: "Success" }
      ],
      edits: 4,
      what: "An old withdrawal after the choice was made again"
    })
    yield* fileShows(store)({
      fileName,
      what: "The choice made again, after the old withdrawal",
      enough: (file) => decided({ file, row: "row-5", text: '"1000"' }) && !decided({ file, row: "row-3", text: "290" })
    })
    yield* readsQuantity(page)({ sku: "ZMQ-7740", value: "1000" })
    yield* screen(run)(page)("13-made-again")
    yield* session.close
  })
