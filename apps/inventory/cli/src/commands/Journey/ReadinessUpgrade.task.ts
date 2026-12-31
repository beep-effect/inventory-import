/**
 * What becomes of a saved draft when the site goes to a newer version of the app, back to the older one and forward
 * again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"

import type { Profile } from "./OfflineBrowser.task.ts"
import { ensure, savedState } from "./OfflineProbe.task.ts"
import { cold, prepare, press, savedChoices, screen, visible } from "./OfflineScreens.task.ts"
import type { Failure, ReadinessStand } from "./ReadinessStand.task.ts"
import type { SavedDraft } from "./ReadinessStand.task.ts"
import { databases, openedCold, unchanged, within } from "./ReadinessStand.task.ts"
import { step, stepLimit } from "./Sample.task.ts"
import { openReview } from "./SharingColleague.task.ts"
import {
  allArrived,
  chosenOffline,
  matchSku,
  opened,
  people,
  preparedProfile,
  readsQuantity,
  reviewAddress,
  sampleCopy,
  typeQuantity
} from "./SharingScreens.task.ts"

const fileName = "saved-by-an-older-version.csv"
const edited = { sku: "SHH-9574", value: "3847" }
const newer =
  "A newer version of the app saved this work. It is still on this device. Prepare online to get that version."

const locked = "Offline import is locked on this device. Check access online to open it again."

/**
 * A closed browser and the draft it keeps, from one start of the site to the next.
 *
 * @category models
 */
export interface Kept {
  readonly profile: Profile
  readonly saved: SavedDraft
}

/**
 * Save a draft with a match, two edits, an Undo and a Redo in the older version of the app.
 *
 * @category programs
 */
export const savedByOlder = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (profile: Profile): Effect.fn.Return<Kept, Failure, FileSystem.FileSystem | Scope.Scope> {
    const here = within(stand)(profile)
    yield* preparedProfile(here)({ member: people.marcus, name: "16-older" })
    const path = yield* sampleCopy(stand.run)({ name: fileName, renamed: true })
    const { close, page } = yield* chosenOffline(here)({ profile, path })
    yield* step(() =>
      page.getByText(`${fileName} · 14 of 15 fields matched`, { exact: true }).waitFor({ timeout: stepLimit })
    )
    yield* matchSku(page)
    yield* visible(page)(savedChoices(1))
    yield* typeQuantity(page)({ sku: edited.sku, value: "3846" })
    yield* visible(page)(savedChoices(2))
    yield* typeQuantity(page)(edited)
    yield* visible(page)(savedChoices(3))
    yield* typeQuantity(page)({ sku: edited.sku, value: "3848" })
    yield* visible(page)(savedChoices(4))
    yield* press(page)("Undo")
    yield* visible(page)(savedChoices(3))
    yield* press(page)("Undo")
    yield* visible(page)(savedChoices(2))
    yield* press(page)("Redo")
    yield* visible(page)(savedChoices(3))
    yield* readsQuantity(page)(edited)
    const saved = yield* savedState(page)
    const { record } = saved
    yield* ensure("The older version did not keep the match, the edits and the choice taken back.")(
      record.pending.length === 3 && record.redo.length === 1
    )
    yield* screen(stand.run)(page)("16-saved-by-older")
    yield* close
    return { profile, saved }
  })

/**
 * Open the draft with the newer version of the app, which upgrades the database and changes none of the choices.
 *
 * **Details**
 *
 * The press on Prepare opens the database, so it is upgraded before the draft is shown. {@link refusedByOlder} proves the
 * upgrade: the version that saved the draft cannot open it any more.
 *
 * @category programs
 */
export const openedByNewer = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* ({ profile, saved }: Kept): Effect.fn.Return<void, Failure, Scope.Scope> {
    const online = yield* opened(stand)({ profile, offline: false })
    yield* prepare(stand.run)({ page: online.page, member: people.marcus, name: "17-newer", signedIn: true })
    yield* online.close
    const { close, page } = yield* openedCold(stand)({ profile, words: savedChoices(3) })
    yield* unchanged(page)(saved)
    yield* readsQuantity(page)(edited)
    yield* screen(stand.run)(page)("17-opened-by-newer")
    yield* close
  })

/**
 * Give the browser the older version again. It says what it cannot open, stays locked without a network and leaves the
 * databases alone.
 *
 * @category programs
 */
export const refusedByOlder = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* ({ profile }: Kept): Effect.fn.Return<void, Failure, Scope.Scope> {
    const online = yield* opened(stand)({ profile, offline: false })
    const { page } = online
    yield* step(() => page.goto(stand.run.origin + "/prepare-offline-import"))
    const before = yield* databases(page)
    yield* press(page)("Prepare this browser")
    yield* visible(page)(newer)
    yield* screen(stand.run)(page)("18-older-prepare")
    // That attempt left the browser locked, so its next page asks for a check first. The check names the reason.
    yield* online.navigate
    yield* visible(page)(locked)
    yield* press(page)("Check access online")
    yield* visible(page)(newer)
    const actions = yield* step(() => page.getByRole("button").count())
    yield* ensure("The older version offers to try a database again that it cannot open.")(actions === 0)
    yield* screen(stand.run)(page)("18-refused-by-older")
    yield* online.close
    const session = yield* opened(stand)({ profile, offline: true })
    yield* cold(session)(locked)
    const after = yield* databases(session.page)
    yield* ensure("The older version removed or added a database.")(
      A.isReadonlyArrayNonEmpty(after) && after.length === before.length
    )
    yield* session.close
  })

/**
 * Get the newest version in a browser that was prepared earlier, on a site that prepares no more, and finish its draft.
 *
 * @category programs
 */
export const finishedWhileOff = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* ({ profile, saved }: Kept): Effect.fn.Return<void, Failure, Scope.Scope> {
    const online = yield* opened(stand)({ profile, offline: false })
    yield* step(() => online.page.goto(stand.run.origin + "/prepare-offline-import"))
    yield* visible(online.page)("This browser was prepared earlier and may still keep work.")
    yield* press(online.page)("Get the newest version")
    yield* visible(online.page)("Ready for offline import")
    yield* screen(stand.run)(online.page)("19-newest-version")
    yield* online.close
    const session = yield* openedCold(stand)({ profile, words: savedChoices(3) })
    const { page } = session
    yield* unchanged(page)(saved)
    yield* readsQuantity(page)(edited)
    yield* session.reconnect
    yield* allArrived(page)(3)
    const address = yield* reviewAddress(page)
    yield* screen(stand.run)(page)("19-finished-while-off")
    yield* openReview(page)({ address, fileName })
    const first = page.getByRole("row").filter({ hasText: edited.sku }).first()
    yield* step(() => first.getByText("3,847").first().waitFor())
    yield* screen(stand.run)(page)("19-online-review")
    yield* session.close
  })
