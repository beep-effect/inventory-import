/**
 * A shared, disposable browser changes account and organization before sign-out. The unrelated account
 * must retain a readable file even if the other account's cleanup was interrupted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import type { Page } from "playwright-core"

import { chooseNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import { captureFailure, shownDialog } from "./Evidence.task.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { hidden, privateCounts, privateIndex, setRole } from "./OfflineAccess.task.ts"
import type { Profile } from "./OfflineBrowser.task.ts"
import { ensure, observe, stateOf } from "./OfflineProbe.task.ts"
import { disconnected } from "./OfflineRecovery.task.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"
import { cold, edit, prepare, press, reviewed, screen, selectFile, signIn, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"

type Failure = JourneyFailed | StepThrew
const dana = "Dana Whitfield"
const elena = "Elena Sokolova"
const leave = "Sign out of all accounts on this browser"

declare global {
  interface Window {
    csvBlocker?: IDBDatabase
  }
}

/**
 * Choose another of the signed-in member's organizations from the site's own menu.
 *
 * @category programs
 */
export const switchTo = (page: Page) =>
  Effect.fnUntraced(function* (name: string): Effect.fn.Return<void, StepThrew> {
    yield* step(() => page.getByRole("button", { name: /Choose an organization$/ }).click())
    yield* step(() => page.getByRole("menuitem", { name: new RegExp("^" + name) }).click())
    yield* step(() =>
      page.getByRole("button", { name: new RegExp("^" + name + ".*Choose an organization$") }).waitFor()
    )
  })

const warning = Effect.fn("journey.warning")(function* (page: Page): Effect.fn.Return<void, StepThrew> {
  yield* press(page)(dana + ". Settings, theme and sign out")
  yield* step(() => page.getByRole("menuitem", { name: leave, exact: true }).click())
  yield* visible(page)("Sign out and discard unsaved work?")
  yield* visible(page)("2 files not uploaded")
  yield* visible(page)("2 decisions not saved")
  yield* shownDialog(page)
})

// Keep an existing database open in another tab. Creating a replacement would invalidate this test.
const block = (page: Page) =>
  Effect.fnUntraced(function* (scope: string): Effect.fn.Return<void, StepThrew> {
    yield* step(() =>
      page.evaluate((scope) => {
        const opened = indexedDB.open("/pglite/private-csv-" + scope)
        opened.onupgradeneeded = () => opened.transaction?.abort()
        opened.onsuccess = () => {
          window.csvBlocker = opened.result
        }
      }, scope)
    )
    yield* step(() => page.waitForFunction(() => window.csvBlocker !== undefined))
  })

const choose = (run: Rehearsal) => (page: Page) =>
  Effect.fnUntraced(function* (quantity: string): Effect.fn.Return<void, Failure> {
    yield* step(() => page.goto(run.origin + "/offline-import/"))
    yield* visible(page)(chooseNote)
    yield* selectFile(page)(run.clean)
    yield* reviewed(page)({ value: "3845", pending: 0 })
    yield* edit(page)(quantity)
    yield* reviewed(page)({ value: quantity, pending: 1 })
  })

const hasWorkspaces = (expected: number) => (counts: Counts) =>
  counts.enrolled === expected && counts.files === expected && counts.databases === expected

// A blocked IndexedDB delete may outlive the app's four-second deadline. Retry the
// offline open to finish removing its marker. No retry may expose a private row.
const finishCleanup = Effect.fn("journey.finishCleanup")(
  function* (page: Page): Effect.fn.Return<void, Failure> {
    let index = yield* privateIndex(page)
    while (A.some(index.entries, (row) => row.clearing)) {
      yield* step(() => page.reload())
      yield* hidden(page)(/not prepared|locked|Cleanup/)
      yield* Effect.sleep("200 millis")
      index = yield* privateIndex(page)
    }
  },
  Effect.timeoutOrElse({
    duration: "20 seconds",
    orElse: () => Effect.fail(JourneyFailed.make({ message: "Cleanup stayed pending after offline restart." }))
  })
)

/**
 * A stale login must not erase the file. Sign out explicitly only after seeing the cross-organization warning.
 * Leave one deletion blocked and prove a cold restart can complete it without exposing either draft.
 *
 * @category programs
 */
export const cleanupCases = (run: Rehearsal) =>
  Effect.fnUntraced(function* (profile: Profile): Effect.fn.Return<
    {
      readonly before: Counts
      readonly disabled: Counts
      readonly pending: Counts
      readonly recovered: Counts
    },
    Failure,
    Scope.Scope
  > {
    const shared = yield* profile.open(false)
    const { page, context } = shared
    const picture = screen(run)
    yield* observe(context)
    yield* signIn(run)({ page, member: elena })
    yield* captureFailure({ page, folder: run.folder })
    yield* step(() => page.goto(run.origin + "/people"))
    yield* setRole(page)({ member: dana, role: "Editor" })
    yield* prepare(run)({ page, member: elena, name: "40-unrelated", signedIn: true })
    const other = yield* step(() => context.newPage())
    yield* captureFailure({ page: other, folder: run.folder, picture: "failure-other-tab" })
    yield* choose(run)(other)("3850")
    const unrelated = yield* stateOf(other)
    // An online reload must not trust an unexpired local grant after the login disappeared.
    yield* step(() => context.clearCookies())
    yield* step(() => other.reload())
    yield* hidden(other)(/locked/)
    yield* picture(other)("41-session-lost")
    yield* prepare(run)({ page, member: dana, name: "42-first" })
    yield* step(() => other.reload())
    yield* visible(other)(chooseNote)
    const empty = yield* step(() => other.getByText("SHH-9574").count())
    yield* ensure("The next account inherited the other account's rows.")(empty === 0)
    yield* choose(run)(other)("3846")
    const first = yield* stateOf(other)
    yield* picture(other)("42-first-draft")
    yield* step(() => page.getByRole("link", { name: "Stay online", exact: true }).click())
    yield* switchTo(page)("Sample Supply")
    yield* hidden(other)(/changed|locked/)
    yield* picture(other)("43-switched")
    yield* step(() => other.reload())
    yield* hidden(other)(/changed|locked/)
    yield* prepare(run)({ page, member: dana, name: "44-second", signedIn: true })
    yield* choose(run)(other)("3847")
    const second = yield* stateOf(other)
    yield* picture(other)("44-second-draft")
    yield* ensure("The memberships share the same private database.")(
      second.owner.enrollment.scope !== first.owner.enrollment.scope
    )
    yield* press(other)("Turn off offline access")
    yield* shownDialog(other)
    yield* picture(other)("44-disable-warning")
    yield* press(other)("Keep my work")
    yield* step(() => other.getByRole("alertdialog").waitFor({ state: "hidden" }))
    yield* reviewed(other)({ value: "3847", pending: 1 })
    yield* run.mark("Cancelling kept the second organization's work")
    yield* press(other)("Turn off offline access")
    yield* press(other)("Remove offline work")
    yield* run.mark("Requested removal of only the second organization's work")
    yield* hidden(other)(/not prepared/)
    const disabled = yield* privateCounts(other)
    yield* ensure("Turning off one organization removed another scope or left a file behind.")(
      hasWorkspaces(2)(disabled)
    )
    yield* picture(other)("45-disabled")
    yield* prepare(run)({ page, member: dana, name: "46-prepared-again", signedIn: true })
    yield* choose(run)(other)("3847")
    yield* step(() => page.getByRole("link", { name: "Stay online", exact: true }).click())
    yield* switchTo(page)("Example Works")
    yield* hidden(other)(/changed|locked/)
    yield* press(other)("Check access online")
    yield* hidden(other)(/locked|changed/)
    yield* prepare(run)({ page, member: dana, name: "47-back", signedIn: true })
    yield* step(() => other.reload())
    yield* reviewed(other)({ value: "3846", pending: 1 })
    yield* ensure("The first organization did not retain its original action.")(
      Eq.equals(first.record, (yield* stateOf(other)).record)
    )
    yield* step(() => page.getByRole("link", { name: "Stay online", exact: true }).click())
    yield* step(() => page.getByRole("button", { name: /Choose an organization$/ }).waitFor())
    const before = yield* privateCounts(page)
    yield* ensure("The three prepared workspaces were not all present before sign-out.")(hasWorkspaces(3)(before))
    yield* warning(page)
    yield* picture(page)("48-warning")
    yield* press(page)("Stay signed in")
    yield* reviewed(other)({ value: "3846", pending: 1 })
    const blocker = yield* step(() => context.newPage())
    yield* step(() => blocker.goto(run.origin + "/robots.txt"))
    yield* block(blocker)(second.owner.enrollment.scope)
    yield* warning(page)
    yield* step(() => page.getByRole("alertdialog").getByRole("button", { name: leave, exact: true }).click())
    yield* hidden(other)(/locked|changed|Cleanup/)
    yield* step(() => page.getByRole("heading", { name: "Sign in", exact: true }).waitFor())
    const pending = yield* privateCounts(page)
    const index = yield* privateIndex(page)
    const blocked = A.findFirst(index.entries, (row) => row.enrollment.scope === second.owner.enrollment.scope)
    yield* ensure("Sign-out failed to lock and mark the blocked membership.")(
      pending.clearing === 1 && pending.enrolled === 2 && O.exists(blocked, (row) => row.locked && row.clearing)
    )
    yield* picture(other)("49-blocked")
    yield* shared.close
    const restart = yield* disconnected(run)(profile)
    yield* cold(restart)(/not prepared|locked|Cleanup/)
    yield* hidden(restart.page)(/not prepared|locked|Cleanup/)
    yield* picture(restart.page)("50-restart")
    yield* finishCleanup(restart.page)
    const recovered = yield* privateCounts(restart.page)
    yield* ensure("Cleanup failed to finish or touched an unrelated account.")(
      recovered.clearing === 0 && hasWorkspaces(1)(recovered)
    )
    yield* restart.close
    const back = yield* profile.open(false)
    yield* observe(back.context)
    yield* prepare(run)({ page: back.page, member: elena, name: "51-survivor" })
    yield* back.navigate
    yield* reviewed(back.page)({ value: "3850", pending: 1 })
    const retained = yield* stateOf(back.page)
    yield* ensure("Another account's private decisions changed during cleanup.")(
      Eq.equals(unrelated.record, retained.record)
    )
    yield* picture(back.page)("52-retained")
    yield* back.close
    return { before, disabled, pending, recovered }
  })

type Counts = Effect.Success<ReturnType<typeof privateCounts>>
