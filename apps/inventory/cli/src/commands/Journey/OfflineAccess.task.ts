/**
 * Membership drills use only the disposable preview's seeded people. Live permission changes happen through
 * the ordinary People screen in a separate profile. No agreement is inferred from a dropped connection.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Page } from "playwright-core"

import { indexKey } from "../../../../src/web/Offline/Index.data.ts"
import { chooseNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import { OfflineIndex } from "../../../../src/web/Offline/values/OfflineIndex.value.ts"
import { captureFailure } from "./Evidence.task.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import type { Profile } from "./OfflineBrowser.task.ts"
import { ensure, firstWorker, interruptNext, observe, stateOf } from "./OfflineProbe.task.ts"
import { disconnected } from "./OfflineRecovery.task.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"
import { cold, edit, prepare, press, reviewed, screen, selectFile, signIn, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"

type Failure = StepThrew | JourneyFailed
const marcus = "Marcus Oyelaran"
const dana = "Dana Whitfield"
const held = { value: "3846", pending: 1 }

/**
 * Read the prepared memberships using the same schema as the page.
 *
 * @category programs
 */
export const privateIndex = (page: Page) =>
  step(() => page.evaluate((key) => localStorage.getItem(key) ?? "", indexKey)).pipe(
    Effect.flatMap((raw) => OfflineIndex.Text.decodeEffect(raw)),
    Effect.catchTag("SchemaError", JourneyFailed.mapError())
  )

/**
 * Verify deletion in the actual files and database stores, not just the enrollment metadata. Its DevTools session ends
 * Chromium's offline emulation, so a page opened offline goes online here.
 *
 * @category programs
 */
export const privateCounts = Effect.fn("journey.privateCounts")(function* (page: Page): Effect.fn.Return<
  {
    readonly enrolled: number
    readonly locked: number
    readonly clearing: number
    readonly files: number
    readonly databases: number
  },
  Failure
> {
  const cdp = yield* step(() => page.context().newCDPSession(page))
  const securityOrigin = new URL(page.url()).origin
  yield* step(() => cdp.send("IndexedDB.enable"))
  const { databaseNames } = yield* step(() => cdp.send("IndexedDB.requestDatabaseNames", { securityOrigin }))
  const { objectStoreDataEntries } = yield* step(() =>
    cdp.send("IndexedDB.requestData", {
      securityOrigin,
      databaseName: "saved-progress",
      objectStoreName: "files",
      skipCount: 0,
      pageSize: 50
    })
  )
  yield* step(() => cdp.detach())
  const { entries } = yield* privateIndex(page)
  return {
    enrolled: entries.length,
    clearing: A.countBy(entries, (row) => row.clearing),
    locked: A.countBy(entries, (row) => row.locked),
    files: objectStoreDataEntries.length,
    // A workspace and its reserve count once, so either one left behind by a removal counts.
    databases: pipe(
      databaseNames,
      A.filter(Str.includes("private-csv-")),
      A.map(Str.replace(/-reserve$/, "")),
      A.dedupe,
      A.length
    )
  }
})

/**
 * Require the actual explanation and the absence of all row text and inputs on a locked page.
 *
 * @category programs
 */
export const hidden = (page: Page) =>
  Effect.fnUntraced(function* (words: RegExp): Effect.fn.Return<void, Failure> {
    yield* visible(page)(words)
    const text = yield* step(() => page.locator("body").innerText())
    const cells = yield* step(() => page.locator('input[aria-label^="Quantity on hand for "]').count())
    yield* ensure("A locked workspace still displayed private work.")(
      cells === 0 && !/SHH-9574|Oak Foam Insert|items_clean\.csv|manual\.csv/.test(text)
    )
  })

/**
 * Change a real synthetic membership from the admin page and verify the server persisted it on reload.
 *
 * @category programs
 */
export const setRole = (page: Page) =>
  Effect.fnUntraced(function* (change: {
    readonly member: string
    readonly role: "Editor" | "Viewer"
  }): Effect.fn.Return<void, StepThrew> {
    const picker = page.getByLabel("Role of " + change.member, { exact: true })
    yield* step(() => picker.click())
    yield* step(() => page.getByRole("option", { name: new RegExp("^" + change.role) }).click())
    yield* step(() => picker.filter({ hasText: change.role }).and(page.locator(":enabled")).waitFor())
    yield* step(() => page.reload())
    yield* step(() => picker.filter({ hasText: change.role }).waitFor())
  })

/**
 * Remove a synthetic membership on the open People page and verify the server's roster no longer holds it.
 *
 * @category programs
 */
export const removeMember = (run: Rehearsal) => (page: Page) =>
  Effect.fnUntraced(function* (member: string): Effect.fn.Return<void, Failure> {
    const person = page.getByRole("row").filter({ hasText: member })
    yield* step(() => person.getByRole("button", { name: "Remove " + member, exact: true }).click())
    // People hides the row optimistically. Wait for the write and a fresh roster before reconnecting.
    const { write } = yield* Effect.all(
      {
        write: step(() =>
          page.waitForResponse(
            (response) =>
              /^(DELETE|POST)$/.test(response.request().method()) && new URL(response.url()).origin === run.origin
          )
        ),
        confirmed: step(() =>
          page.getByRole("alertdialog").getByRole("button", { name: "Remove", exact: true }).click()
        )
      },
      { concurrency: "unbounded" }
    )
    yield* ensure("The local removal request failed.")(write.ok())
    yield* step(() => person.waitFor({ state: "hidden" }))
    yield* step(() => page.reload())
    yield* step(() => page.getByLabel("Role of " + dana, { exact: true }).waitFor())
    yield* ensure("The fresh roster still contains the removed member.")((yield* step(() => person.count())) === 0)
  })

// A failed database open must not give Retry a way around a connected permission check.
const retryEntry = (run: Rehearsal) =>
  Effect.fnUntraced(function* (editor: Profile): Effect.fn.Return<void, Failure, Scope.Scope> {
    yield* editor.start
    for (const online of [false, true]) {
      const session = yield* disconnected(run)(editor)
      const { page } = session
      yield* firstWorker(page)("private-csv-rejected")
      yield* cold(session)(/The update of your saved work did not finish/)
      yield* hidden(page)(/The update of your saved work did not finish/)
      if (online) {
        yield* session.reconnect
        yield* step(() => page.waitForFunction(() => navigator.onLine))
      }
      yield* press(page)("Retry")
      yield* visible(page)(chooseNote)
      const requests = yield* editor.counts
      yield* ensure("Retry used the wrong permission path or sent work.")(
        requests.access === (online ? 1 : 0) &&
          (online || requests.sharing === 0) &&
          requests.unexpected === 0 &&
          requests.sockets === 0
      )
      yield* screen(run)(page)(online ? "30-connected-retry" : "30-offline-retry")
      yield* session.close
    }
  })

// Stop after inserting the chunks but before the final permission fence allows the transaction to commit.
const interruptStaging = (run: Rehearsal) =>
  Effect.fnUntraced(function* (editor: Profile): Effect.fn.Return<string, Failure, Scope.Scope> {
    const session = yield* disconnected(run)(editor)
    const { page } = session
    yield* cold(session)(chooseNote)
    yield* interruptNext(page)
    yield* selectFile(page)(run.clean)
    yield* step(() => page.waitForFunction(() => window.csvObservations.stopped))
    const row = A.head((yield* privateIndex(page)).entries)
    const file = O.flatMap(row, (entry) => entry.file)
    if (O.isNone(file) || !O.exists(row, (entry) => O.isNone(entry.revision) && entry.pending === 0))
      return yield* JourneyFailed.make({ message: "The unfinished read lost its file or claimed a saved revision." })
    yield* ensure("The unfinished read showed a saved draft.")(
      (yield* step(() => page.getByText(/Saved on this device|SHH-9574/).count())) === 0
    )
    yield* screen(run)(page)("30-staging")
    yield* session.close
    return file.value
  })

// Playwright rolls back the clock of the entire context. Either tab can take the enrollment lock first.
const rollBackClock = (run: Rehearsal) =>
  Effect.fnUntraced(function* (page: Page): Effect.fn.Return<number, Failure, Scope.Scope> {
    const twin = yield* step(() => page.context().newPage())
    yield* captureFailure({ page: twin, folder: run.folder, picture: "failure-other-tab" })
    yield* step(() => twin.goto(run.origin + "/offline-import/"))
    yield* reviewed(twin)(held)
    const now = yield* Clock.currentTimeMillis
    yield* step(() => page.clock.setFixedTime(now - 3600000))
    yield* step(() => page.evaluate(() => window.dispatchEvent(new Event("focus"))))
    yield* hidden(page)(/clock moved back|draft is locked/)
    yield* hidden(twin)(/clock moved back|draft is locked/)
    const first = yield* step(() => page.getByText(/clock moved back/).isVisible())
    yield* visible(first ? page : twin)(/clock moved back/)
    yield* visible(first ? twin : page)(/draft is locked/)
    yield* screen(run)(first ? page : twin)("31-clock")
    yield* screen(run)(first ? twin : page)("31-other-tab")
    return now
  })

interface AccessEvidence {
  readonly timeout: Effect.Success<ReturnType<typeof privateCounts>>
  readonly preservedAfterTimeout: boolean
  readonly viewerDisabled: boolean
  readonly restoredHistory: boolean
  readonly removed: Effect.Success<ReturnType<typeof privateCounts>>
}

/**
 * Guard both a closed profile and a visible tab against stale access. A clock rollback and expiry must
 * preserve the edit, a viewer can see but cannot modify it, and only a signed removal can erase it.
 *
 * @category programs
 */
export const accessCases = (run: Rehearsal) =>
  Effect.fnUntraced(function* (profiles: {
    readonly editor: Profile
    readonly admin: Profile
  }): Effect.fn.Return<AccessEvidence, Failure, Scope.Scope> {
    const { editor, admin } = profiles
    const picture = screen(run)
    const first = yield* editor.open(false)
    yield* prepare(run)({ page: first.page, member: marcus, name: "30-editor" })
    yield* first.close
    yield* retryEntry(run)(editor)
    const source = yield* interruptStaging(run)(editor)
    const off = yield* disconnected(run)(editor)
    yield* cold(off)("Provisional totals")
    yield* reviewed(off.page)({ value: "3845", pending: 0 })
    const resumed = yield* stateOf(off.page)
    yield* ensure("Restart did not recover the original private file at its first revision.")(
      resumed.record.file === source && resumed.record.revision === 0
    )
    yield* picture(off.page)("30-resumed")
    yield* edit(off.page)("3846")
    yield* reviewed(off.page)(held)
    const saved = yield* stateOf(off.page)
    const now = yield* rollBackClock(run)(off.page)
    yield* off.close
    const locked = yield* editor.open(false)
    yield* observe(locked.context)
    yield* locked.navigate
    yield* hidden(locked.page)(/locked/)
    // Hold one permission response until the page's own deadline. A timeout must never authorize erasure.
    let withheld = false
    yield* step(() =>
      locked.page.route(
        "**/api/auth/offline-import",
        () => {
          withheld = true
        },
        { times: 1 }
      )
    )
    yield* press(locked.page)("Check access online")
    yield* hidden(locked.page)(/Connect to check access/)
    const timeout = yield* privateCounts(locked.page)
    yield* ensure("The missing response did not leave the membership locked with its file intact.")(
      withheld && Eq.equals(timeout, { enrolled: 1, locked: 1, clearing: 0, files: 1, databases: 1 })
    )
    yield* picture(locked.page)("31-timeout")
    yield* press(locked.page)("Check access online")
    yield* reviewed(locked.page)(held)
    const preservedAfterTimeout = Eq.equals(saved.record, (yield* stateOf(locked.page)).record)
    yield* ensure("A timeout changed the pending work.")(preservedAfterTimeout)
    yield* locked.close
    const expired = yield* disconnected(run)(editor)
    yield* step(() => expired.page.clock.setFixedTime(now + 90000000))
    yield* cold(expired)(/Offline access ended/)
    yield* hidden(expired.page)(/Offline access ended/)
    yield* picture(expired.page)("32-expired")
    yield* expired.close
    const manager = yield* admin.open(false)
    yield* signIn(run)({ page: manager.page, member: dana })
    yield* step(() => manager.page.goto(run.origin + "/people"))
    yield* setRole(manager.page)({ member: marcus, role: "Viewer" })
    const viewer = yield* editor.open(false)
    yield* observe(viewer.context)
    yield* viewer.navigate
    yield* press(viewer.page)("Check access online")
    yield* reviewed(viewer.page)(held)
    yield* visible(viewer.page)("Read only")
    const viewerDisabled = yield* step(() =>
      viewer.page.getByLabel("Quantity on hand for SHH-9574", { exact: true }).isDisabled()
    )
    yield* ensure("A downgraded member could edit the local CSV.")(viewerDisabled)
    yield* picture(viewer.page)("33-viewer")
    yield* viewer.close
    const same = yield* disconnected(run)(editor)
    yield* cold(same)("Read only")
    yield* reviewed(same.page)(held)
    yield* setRole(manager.page)({ member: marcus, role: "Editor" })
    yield* same.reconnect
    yield* step(() => same.page.getByText("Read only", { exact: true }).waitFor({ state: "hidden" }))
    yield* reviewed(same.page)(held)
    const after = yield* stateOf(same.page)
    const restoredHistory = Eq.equals(saved.record, after.record)
    yield* ensure("Renewing permission changed the private draft.")(restoredHistory)
    yield* picture(same.page)("34-restored")
    yield* step(() => same.context.setOffline(true))
    yield* step(() => same.page.waitForFunction(() => !navigator.onLine))
    yield* removeMember(run)(manager.page)(marcus)
    yield* run.mark("Removal persisted in the local roster")
    const { answer } = yield* Effect.all(
      {
        answer: step(() =>
          same.page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/offline-import")
        ),
        network: same.reconnect
      },
      { concurrency: "unbounded" }
    )
    yield* ensure("Rechecking the removed membership failed.")(answer.ok())
    yield* run.mark("Received the membership recheck")
    yield* hidden(same.page)(/This membership ended/)
    const removed = yield* privateCounts(same.page)
    yield* ensure("A confirmed removal left private work on the device.")(
      removed.enrolled === 0 && removed.files === 0 && removed.databases === 0
    )
    yield* picture(same.page)("35-removed")
    yield* same.close
    yield* manager.close
    return { timeout, preservedAfterTimeout, viewerDisabled, restoredHistory, removed }
  })
