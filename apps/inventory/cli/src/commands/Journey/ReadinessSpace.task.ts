/**
 * What becomes of a draft when the browser gives it no more room: at the first save, at an edit and at a reload, with
 * the reserve and without it. The browser is given a limit. The computer's own disk is never filled.
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"

import type { Page } from "playwright-core"

import { chooseNote, noRoomToSave, savedWorkOpen } from "../../../../src/web/Offline/SharedWords.data.ts"
import { skuOf } from "../OfflineMeasure/SyntheticFile.rules.ts"
import { verifiedAfter } from "./ComparisonScreens.task.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import type { Profile, Session } from "./OfflineBrowser.task.ts"
import { storageEstimate } from "./OfflineBrowser.task.ts"
import { beforeNextWrite, ensure, savedState } from "./OfflineProbe.task.ts"
import { cold, press, savedChoices, screen, selectFile, visible } from "./OfflineScreens.task.ts"
import type { MadeFile } from "./ReadinessFiles.task.ts"
import { madeCsv } from "./ReadinessFiles.task.ts"
import type { Failure, ReadinessStand, Reading } from "./ReadinessStand.task.ts"
import {
  alone,
  hasReserve,
  isSaved,
  onlyEntry,
  openedCold,
  preparedFor,
  saveFile,
  unchanged,
  until,
  wholeDraft
} from "./ReadinessStand.task.ts"
import { step, stepLimit } from "./Sample.task.ts"
import { anotherTab, opened, readsQuantity, typeQuantity } from "./SharingScreens.task.ts"

declare global {
  interface Window {
    /** Whether the browser has refused a write of the drill's own for want of room. */
    spaceRefused?: boolean
  }
}

/** What an edit still finds, so that the refusal comes from the browser and not from the page's own look at the room. */
const crumbs = 512 * 1024

/** The room one browser gives the site, as long as its page is open. */
interface Disk {
  /** Leave no more room than {@link crumbs}, and give the milliseconds it took the browser to notice. */
  readonly fill: Effect.Effect<number, Failure>
  readonly free: Effect.Effect<void, Failure>
}

// Chromium keeps to a new limit only once it counts its room again, which takes it up to half a minute. So a write of
// the drill's own has to be refused first.
const writesUntilRefused = (page: Page) =>
  step(() =>
    page.waitForFunction(
      () => {
        if (window.spaceRefused === true) return true
        const opening = indexedDB.open("space-probe", 1)
        opening.onupgradeneeded = () => opening.result.createObjectStore("s")
        opening.onsuccess = () => {
          const db = opening.result
          const change = db.transaction("s", "readwrite")
          change.objectStore("s").put(crypto.getRandomValues(new Uint8Array(1024)), "k")
          change.oncomplete = () => db.close()
          change.onabort = () => {
            db.close()
            window.spaceRefused = change.error?.name === "QuotaExceededError"
          }
        }
        return false
      },
      undefined,
      { polling: 100, timeout: stepLimit }
    )
  ).pipe(
    Effect.andThen(
      step(() =>
        page.evaluate(() => {
          window.spaceRefused = false
          indexedDB.deleteDatabase("space-probe")
        })
      )
    )
  )

const bytesUsed = (page: Page) => storageEstimate(page).pipe(Effect.map(({ usage = 0 }) => usage))

/** The bytes the site uses, once two readings in a row agree. */
const settledUse = (page: Page) =>
  until({
    what: "The bytes this browser uses",
    read: Effect.all([bytesUsed(page), Effect.delay(bytesUsed(page), "500 millis")], { concurrency: 1 }),
    enough: ([before, after]) => before === after
  }).pipe(Effect.map(([used]) => used))

const diskOf = Effect.fn("journey.readiness.diskOf")(function* ({
  context,
  page
}: Session): Effect.fn.Return<Disk, Failure> {
  // The limit lasts as long as this session, so it is never detached. It has a tab of its own: with a second session on
  // the page itself, Chromium tells that page after a reload that it is online.
  const holder = yield* step(() => context.newPage())
  const cdp = yield* step(() => context.newCDPSession(holder))
  const { origin } = new URL(page.url())
  const limit = (room: { readonly quotaSize?: number }) =>
    step(() => cdp.send("Storage.overrideQuotaForOrigin", { origin, ...room })).pipe(Effect.asVoid)
  const fill = Effect.fnUntraced(function* (): Effect.fn.Return<number, Failure> {
    const begun = yield* Clock.currentTimeMillis
    yield* limit({ quotaSize: 1 })
    yield* writesUntilRefused(page)
    const used = yield* settledUse(page)
    yield* limit({ quotaSize: used + crumbs })
    return (yield* Clock.currentTimeMillis) - begun
  })
  return { fill: fill(), free: limit({}) }
})

const lastSave = "This device has no room to save. This is your last save. Free some space, then retry."
const notSaved = "Not saved."

interface Edited {
  readonly page: Page
  readonly disk: Disk
  /** The choices saved so far. The next edit goes to the row after them. */
  readonly saved: number
}

const valueOf = (nth: number) => `${nth + 700}`

/** The value a row shows before anyone edits it. */
const quantityShown = (page: Page) => (sku: string) =>
  step(() => page.getByLabel("Quantity on hand for " + sku, { exact: true }).inputValue())

/** What one edit on a full disk came to, and the value its row had before. */
interface Outcome {
  readonly kept: boolean
  readonly before: string
}

/** Edits the next row on a full disk. */
const editedFull = Effect.fnUntraced(function* ({ disk, page, saved }: Edited): Effect.fn.Return<Outcome, Failure> {
  yield* disk.fill
  const before = yield* quantityShown(page)(skuOf(saved))
  yield* typeQuantity(page)({ sku: skuOf(saved), value: valueOf(saved) })
  const kept = page.getByText(savedChoices(saved + 1))
  const refused = page.getByText(notSaved)
  yield* step(() => kept.or(refused).first().waitFor({ timeout: stepLimit }))
  return { before, kept: (yield* step(() => refused.count())) === 0 }
})

/** How many edits a drill makes at most. The browser can drop older versions of its files, which makes room again. */
const mostEdits = 8

/** Edits one row after the other on a full disk until `enough`, and gives how many were saved and the last row's value. */
const editsUntil = Effect.fnUntraced(function* (
  input: Edited & {
    readonly what: string
    readonly enough: (saved: boolean) => Effect.Effect<boolean, Failure>
  }
): Effect.fn.Return<{ readonly saved: number; readonly before: string }, Failure> {
  let { saved } = input
  for (let nth = 0; nth < mostEdits; nth++) {
    const { before, kept } = yield* editedFull({ ...input, saved })
    if (kept) saved++
    const enough = yield* input.enough(kept)
    if (enough) return { saved, before }
  }
  return yield* JourneyFailed.make({ message: `${mostEdits} edits on a full disk never ${input.what}.` })
})

/** Chooses a file, and fills the disk once the browser keeps the file and before its rows are saved. */
const chosenThenFull = (input: { readonly page: Page; readonly disk: Disk; readonly file: MadeFile }) =>
  beforeNextWrite(input.page)({
    cause: selectFile(input.page)(input.file.path),
    meanwhile: input.disk.fill
  })

/** Fills the disk before the first save: the reserve makes the room, and every row is saved. */
const fullAtFirstSave = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly file: MadeFile
  }): Effect.fn.Return<Reading, Failure, Scope.Scope> {
    const { file, profile } = input
    const session = yield* opened(stand)({ profile, offline: true })
    const { page } = session
    yield* stand.offer(session.context)
    yield* cold(session)(chooseNote)
    const reserved = yield* hasReserve(page)
    yield* ensure("A prepared browser keeps no reserve.")(reserved)
    const disk = yield* diskOf(session)
    const noticedMs = yield* chosenThenFull({ page, disk, file })
    yield* visible(page)("Review " + file.name)
    yield* isSaved(page)
    yield* until({ what: "The reserve after a rescue", read: hasReserve(page), enough: (has) => !has })
    yield* wholeDraft(page)(file)
    yield* screen(stand.run)(page)("05-rescued-first-save")
    yield* disk.free
    yield* session.reconnect
    yield* verifiedAfter(page)("")
    yield* session.close
    return { noticedMs }
  })

/** Leaves the page with a value that is not saved. The browser asks first, and the person stays. */
const asksBeforeLeaving = Effect.fn("journey.readiness.asksBeforeLeaving")(function* (
  page: Page
): Effect.fn.Return<void, Failure> {
  const [dialog] = yield* Effect.all(
    [
      step(() => page.waitForEvent("dialog", { timeout: stepLimit })),
      step(() => page.close({ runBeforeUnload: true }))
    ],
    { concurrency: "unbounded" }
  )
  yield* ensure("The page let go of a value that is not saved without asking.")(dialog.type() === "beforeunload")
  yield* step(() => dialog.dismiss())
})

type Counts = Effect.Success<Profile["counts"]>

const stillInThisTab =
  "Not saved. Your last change is still in this tab. This device has no room to save. Free some space, then retry."

/** The words on sharing of a draft that no import has yet. */
const sharingWords = /On this device for now\.|Sharing the file\./

/** What stands beside the words on sharing while the page is online and its worker has no room to write. */
const sendsLater = "Nothing is sent until there is room on this device and you retry."

/**
 * Connects a page whose last value is not saved, while the disk is full: it checks the access, keeps the value with its
 * Retry, sends nothing of the draft and says so. The page stays connected. Gives the counts from before it connected.
 */
const sharesNothing = Effect.fnUntraced(function* (input: {
  readonly profile: Profile
  readonly session: Session
  readonly disk: Disk
}): Effect.fn.Return<Counts, Failure> {
  const { disk, profile, session } = input
  const { page } = session
  yield* disk.fill
  const before = yield* profile.counts
  const { enrollment } = yield* onlyEntry(page)
  yield* session.reconnect
  // The page takes the draft off the screen for a check and shows it again after its worker opened the work anew. The
  // inventory's time tells nothing here, for the page cannot save a new one.
  yield* until({ what: "Access checks", read: profile.counts, enough: ({ access }) => access > before.access })
  yield* until({
    what: "The access after the check",
    read: onlyEntry(page).pipe(
      Effect.map(({ enrollment: { grant }, locked }) => ({ locked, isNew: grant !== enrollment.grant }))
    ),
    enough: ({ isNew, locked }) => isNew && !locked
  })
  yield* visible(page)(stillInThisTab)
  yield* step(() => page.getByRole("button", { name: "Retry save", exact: true }).waitFor())
  yield* visible(page)(sendsLater)
  const confirm = yield* step(() => page.getByRole("button", { name: /Confirm|^Import [0-9]/ }).count())
  yield* ensure("The page offers to confirm a draft whose last value is not saved.")(confirm === 0)
  return before
})

/**
 * Longer than a sender waits between its first tries. It sends as soon as its worker is open, and after a try without
 * an answer once more one second later and again after two.
 */
const threeTries = "5 seconds"

/** Checks that nothing of the draft was sent since `before`, once a sender would have tried three times. */
const stillSharesNothing = Effect.fnUntraced(function* (input: {
  readonly profile: Profile
  readonly before: Counts
}): Effect.fn.Return<void, Failure> {
  const after = yield* Effect.delay(input.profile.counts, threeTries)
  yield* ensure("The page shared a draft whose last value is not saved.")(after.sharing === input.before.sharing)
})

/** Waits until the page sends the draft again, and says no more that it waits for room. */
const sendsAgain = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly profile: Profile
  readonly before: Counts
}): Effect.fn.Return<void, Failure> {
  const { before, page, profile } = input
  yield* until({
    what: "Sharing after the room came back",
    read: profile.counts,
    enough: ({ sharing }) => sharing > before.sharing
  })
  yield* visible(page)(sharingWords)
  const waits = yield* step(() => page.getByText(sendsLater).count())
  yield* ensure("The page sends the draft and says that it waits for room.")(waits === 0)
})

/**
 * Refuses one more value, connects on the full disk, makes room and presses Retry: the value is saved, and sending starts
 * again with that press. The next check proves the storage by writing and takes the reserve back.
 */
const savedAfterRoom = Effect.fnUntraced(function* (
  input: Edited & { readonly profile: Profile; readonly session: Session; readonly run: ReadinessStand["run"] }
): Effect.fn.Return<void, Failure> {
  const { disk, page, profile, session } = input
  yield* step(() => session.context.setOffline(true))
  const { saved } = yield* editsUntil({
    ...input,
    what: "was refused after the room came back",
    enough: (kept) => Effect.succeed(!kept)
  })
  const unsent = yield* sharesNothing(input)
  const kept = { sku: skuOf(saved), value: valueOf(saved) }
  yield* readsQuantity(page)(kept)
  yield* stillSharesNothing({ profile, before: unsent })
  yield* disk.free
  yield* screen(input.run)(page)("08-connected-without-room")
  const before = yield* profile.counts
  yield* press(page)("Retry save")
  yield* visible(page)(savedChoices(saved + 1))
  yield* readsQuantity(page)(kept)
  yield* sendsAgain({ page, profile, before })
  yield* step(() => session.context.setOffline(true))
  yield* session.reconnect
  yield* until({ what: "The reserve after a check with room", read: hasReserve(page), enough: (has) => has })
  yield* readsQuantity(page)(kept)
  const { record } = yield* savedState(page)
  yield* ensure("The value saved after the room came back is not in the database.")(record.pending.length === saved + 1)
})

/**
 * Fill the disk at the first save, at edits and at a reload. The reserve rescues once at a time, then the page keeps
 * the refused value on screen, also when the connection returns, and after a reload shows the last save without it.
 *
 * @category programs
 */
export const fullDisk = Effect.fn("journey.readiness.fullDisk")(function* (
  shared: ReadinessStand
): Effect.fn.Return<Reading, Failure, FileSystem.FileSystem | Scope.Scope> {
  const stand = alone(shared)
  const { run } = stand
  const file = yield* madeCsv(run)({ name: "full-disk.csv", rows: 1000 })
  const profile = yield* preparedFor(stand)("05-full")
  yield* profile.start
  const first = yield* fullAtFirstSave(stand)({ profile, file })

  const session = yield* openedCold(stand)({ profile, words: "Inventory last verified" })
  const { page } = session
  yield* stand.offer(session.context)
  yield* isSaved(page)
  yield* until({ what: "The reserve after a new start", read: hasReserve(page), enough: (has) => has })
  const disk = yield* diskOf(session)
  const { saved: rescued } = yield* editsUntil({
    page,
    disk,
    saved: 0,
    what: "used the reserve",
    enough: (kept) =>
      kept
        ? hasReserve(page).pipe(Effect.map((has) => !has))
        : Effect.fail(JourneyFailed.make({ message: "An edit was refused although the reserve was there." }))
  })
  yield* visible(page)("Inventory last verified")
  yield* screen(run)(page)("06-rescued-edit")
  const { before: original, saved } = yield* editsUntil({
    page,
    disk,
    saved: rescued,
    what: "was refused",
    enough: (kept) => Effect.succeed(!kept)
  })
  const refused = { sku: skuOf(saved), value: valueOf(saved) }
  const lastSaved = { sku: refused.sku, value: original }
  yield* readsQuantity(page)(refused)
  const kept = yield* savedState(page)
  yield* ensure("The database holds the value it refused, or lost one it had saved.")(
    kept.record.pending.length === saved
  )
  yield* screen(run)(page)("07-refused-edit")
  yield* asksBeforeLeaving(page)
  const unsent = yield* sharesNothing({ profile, session, disk })
  yield* readsQuantity(page)(refused)
  yield* stillSharesNothing({ profile, before: unsent })
  yield* step(() => session.context.setOffline(true))
  yield* run.mark("An access check on the full disk kept the value that is not saved, and sent nothing")

  yield* disk.fill
  yield* step(() => page.reload())
  const isOffline = yield* step(() => page.evaluate(() => !navigator.onLine))
  yield* ensure("The page was not reloaded without a network.")(isOffline)
  yield* visible(page)(lastSave)
  yield* unchanged(page)(kept)
  yield* readsQuantity(page)(lastSaved)
  yield* screen(run)(page)("08-last-save")
  yield* disk.free
  yield* press(page)("Retry")
  yield* visible(page)(savedChoices(saved))
  yield* unchanged(page)(kept)
  yield* readsQuantity(page)(lastSaved)
  const before = yield* profile.counts
  yield* session.reconnect
  yield* sendsAgain({ page, profile, before })
  yield* unchanged(page)(kept)
  yield* readsQuantity(page)(lastSaved)
  yield* savedAfterRoom({ page, disk, saved, profile, session, run })
  yield* session.close
  const { sockets, unexpected } = yield* profile.counts
  yield* ensure(`The private page sent ${unexpected} requests it never should, and opened ${sockets} sockets.`)(
    unexpected === 0 && sockets === 0
  )
  return { ...first, savedByReserve: rescued, savedBeforeRefusal: saved }
})

/**
 * Prepares the browser again on a disk that refused an edit. The page does not call it ready: it says that the saved work
 * is open and that there is no room. Its link opens the last save, without the refused edit.
 */
const preparedWithoutRoom = Effect.fnUntraced(function* (input: {
  readonly stand: ReadinessStand
  readonly session: Session
  readonly saved: number
}): Effect.fn.Return<void, Failure, Scope.Scope> {
  const { session, stand } = input
  const { page } = session
  const disk = yield* diskOf(session)
  const { before, saved } = yield* editsUntil({
    page,
    disk,
    saved: input.saved,
    what: "was refused",
    enough: (kept) => Effect.succeed(!kept)
  })
  const kept = yield* savedState(page)
  yield* disk.fill
  const online = yield* anotherTab(stand)(session.context)
  // Closed first: once connected, the offline page would check the access too, and replace what this preparation is given.
  yield* step(() => page.close())
  yield* session.reconnect
  yield* step(() => online.goto(stand.run.origin + "/prepare-offline-import"))
  yield* press(online)("Prepare this browser")
  yield* visible(online)(savedWorkOpen)
  yield* visible(online)(noRoomToSave)
  const ready = yield* step(() => online.getByText("Ready for offline import").count())
  yield* ensure("A browser that can save nothing is called ready.")(ready === 0)
  yield* screen(stand.run)(online)("09-prepared-without-room")
  yield* step(() => online.getByRole("link", { name: "Open offline import", exact: true }).click())
  yield* visible(online)(lastSave)
  yield* unchanged(online)(kept)
  yield* readsQuantity(online)({ sku: skuOf(saved), value: before })
})

/**
 * Refuse a first save that not even the reserve makes room for, refuse the next file with no reserve left, and save
 * both the file and a refused edit once there is room. Then prepare the browser again while there is none.
 *
 * @category programs
 */
export const refusedFirstSave = Effect.fn("journey.readiness.refusedFirstSave")(function* (
  shared: ReadinessStand
): Effect.fn.Return<Reading, Failure, FileSystem.FileSystem | Scope.Scope> {
  const stand = alone(shared)
  const { run } = stand
  const big = yield* madeCsv(run)({ name: "too-big-for-now.csv", rows: 3000, full: true })
  const small = yield* madeCsv(run)({ name: "no-room-either.csv", rows: 1000 })
  const profile = yield* preparedFor(stand)("09-refused")
  const session = yield* opened(stand)({ profile, offline: true })
  const { page } = session
  yield* cold(session)(chooseNote)
  const disk = yield* diskOf(session)
  yield* chosenThenFull({ page, disk, file: big })
  yield* visible(page)(
    `The rows of "${big.name}" were not saved on this device, and nothing half saved is left. Free some space, then choose the file again.`
  )
  const has = yield* hasReserve(page)
  yield* ensure("The save was refused before the reserve was given up.")(!has)
  yield* screen(run)(page)("09-refused-first-save")
  yield* disk.fill
  yield* selectFile(page)(small.path)
  yield* visible(page)(new RegExp(`${small.name}" (were|was) not (saved|kept) on this device`))
  yield* disk.free
  yield* saveFile(page)(big)
  yield* wholeDraft(page)(big)
  const { saved } = yield* editsUntil({
    page,
    disk,
    saved: 0,
    what: "was refused",
    enough: (kept) => Effect.succeed(!kept)
  })
  yield* disk.free
  yield* press(page)("Retry save")
  yield* visible(page)(savedChoices(saved + 1))
  yield* readsQuantity(page)({ sku: skuOf(saved), value: valueOf(saved) })
  const kept = yield* savedState(page)
  yield* session.close
  const again = yield* openedCold(stand)({ profile, words: savedChoices(saved + 1) })
  yield* unchanged(again.page)(kept)
  yield* readsQuantity(again.page)({ sku: skuOf(saved), value: valueOf(saved) })
  yield* preparedWithoutRoom({ stand, session: again, saved: saved + 1 })
  yield* again.close
  return { bytes: big.bytes, rows: big.rows, editsUntilRefused: saved }
})
