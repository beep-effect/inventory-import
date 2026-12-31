/**
 * Close the database owner during a real update, then verify both the last saved screen and the history
 * returned by its successor. Each explicit reopen creates a new Chromium process on the same disk profile.
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as Scope from "effect/Scope"

import type { Page } from "playwright-core"

import { captureFailure } from "./Evidence.task.ts"
import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import type { Profile, Session } from "./OfflineBrowser.task.ts"
import { storageEstimate } from "./OfflineBrowser.task.ts"
import { collide, ensure, interruptNext, observe, stateOf, verifyEdit } from "./OfflineProbe.task.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"
import { edit, press, reviewed, savedChoices, screen, selectFile, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"

type Failure = JourneyFailed | StepThrew
const original = { value: "3845", pending: 1 }
const edited = { value: "3846", pending: 2 }

/**
 * Start observing before the page can request its first private read.
 *
 * @category programs
 */
export const disconnected = (run: Rehearsal) =>
  Effect.fnUntraced(function* (profile: Profile): Effect.fn.Return<Session, Failure, Scope.Scope> {
    const session = yield* profile.open(true)
    yield* observe(session.context)
    yield* captureFailure({ page: session.page, folder: run.folder })
    return session
  })

const checkAccess = Effect.fnUntraced(function* (session: Session): Effect.fn.Return<void, Failure> {
  const { page } = session
  const { answer } = yield* Effect.all(
    {
      answer: step(() =>
        page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/offline-import")
      ),
      network: session.reconnect
    },
    { concurrency: "unbounded" }
  )
  yield* ensure("The permission check returned HTTP " + answer.status() + ".")(answer.ok())
  yield* ensure("Reconnection did not complete a non-cacheable access check.")(
    answer.ok() && answer.request().method() === "POST" && answer.headers()["cache-control"] === "private, no-store"
  )
})

/**
 * Whether a private page asked for nothing it should not: one permission check once connected and none before, and no
 * work sent while disconnected.
 *
 * **Details**
 *
 * Once connected the page shares its draft by itself. The journey stops those requests and counts them, so they are
 * allowed there.
 *
 * @category predicates
 */
export const expectedTraffic =
  ({ connected }: { readonly connected: boolean }) =>
  (traffic: Effect.Success<Profile["counts"]>) =>
    traffic.access === (connected ? 1 : 0) &&
    (connected || traffic.sharing === 0) &&
    traffic.unexpected === 0 &&
    traffic.sockets === 0

/**
 * Reconnect only after every private operation. A real signed check and a fresh worker read must finish.
 *
 * @category programs
 */
export const reconnect = (session: Session) =>
  Effect.fnUntraced(function* (input: { readonly profile: Profile; readonly rejected?: Rehearsal }): Effect.fn.Return<
    {
      readonly disconnected: Effect.Success<Profile["counts"]>
      readonly reconnected: Effect.Success<Profile["counts"]>
    },
    Failure
  > {
    const { page } = session
    const { profile, rejected } = input
    if (rejected !== undefined) yield* refuseSave({ page, origin: rejected.origin })
    const before = yield* stateOf(page)
    const prior = yield* profile.counts
    yield* ensure("The offline page tried to send work or to renew access while disconnected.")(
      expectedTraffic({ connected: false })(prior)
    )
    yield* checkAccess(session)
    if (rejected !== undefined) {
      yield* visible(page)("Your last change is still in this tab.")
      yield* unsaved(page)
      yield* screen(rejected)(page)("22-unsaved-recheck")
      yield* press(page)("Reopen last save")
      yield* reviewed(page)({ value: "3847", pending: 2 })
    }
    yield* visible(page)("Saved on this device")
    const after = yield* stateOf(page)
    const traffic = yield* profile.counts
    yield* ensure("Reconnection sent something other than its own sharing, or changed the private draft.")(
      expectedTraffic({ connected: true })(traffic) &&
        before.owner.owner !== after.owner.owner &&
        Eq.equals(before.record, after.record)
    )
    return { disconnected: prior, reconnected: traffic }
  })

/**
 * Rename no cells. The missing list must contain exactly the SKU before a human chooses column A.
 *
 * @category programs
 */
export const matchManually = (run: Rehearsal) =>
  Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, Failure> {
    yield* selectFile(page)(run.renamed)
    yield* visible(page)("Match columns")
    yield* visible(page)("14 of 15 fields matched")
    const match = yield* stateOf(page)
    const next = page.getByRole("button", { name: "Continue to Review", exact: true })
    yield* ensure("The renamed heading must require only the SKU.")(
      !match.draft.reviewing && Eq.equals(match.record.missing, ["sku"]) && (yield* step(() => next.isDisabled()))
    )
    yield* screen(run)(page)("12-match")
    yield* step(() => page.getByLabel("File column for SKU", { exact: true }).click())
    yield* step(() => page.getByRole("option", { name: "A: Bin X7", exact: true }).click())
    yield* visible(page)("15 of 15 fields matched")
    yield* screen(run)(page)("13-mapped")
    yield* step(() => next.click())
    yield* reviewed(page)(original)
    const mapped = yield* stateOf(page)
    yield* press(page)("Undo")
    yield* visible(page)("14 of 15 fields matched")
    yield* screen(run)(page)("13-undo-mapping")
    yield* press(page)("Redo")
    yield* visible(page)("15 of 15 fields matched")
    yield* step(() => next.click())
    yield* reviewed(page)(original)
    yield* ensure("Redo replaced the original mapping.")(
      Eq.equals(mapped.record.pending, (yield* stateOf(page)).record.pending)
    )
    yield* screen(run)(page)("14-review")
  })

/**
 * Another tab recovers the acknowledged edit after both a duplicate-key rejection and the interrupted 3,999.
 *
 * @category programs
 */
export const takeOver = (run: Rehearsal) =>
  Effect.fnUntraced(function* (session: Session): Effect.fn.Return<Page, Failure, Scope.Scope> {
    const { page, context } = session
    const before = yield* stateOf(page)
    yield* collide(page)
    yield* run.mark("Duplicate key refused")
    const other = yield* step(() => context.newPage())
    yield* captureFailure({ page: other, folder: run.folder, picture: "failure-other-tab" })
    yield* step(() => other.goto(run.origin + "/offline-import/"))
    yield* reviewed(other)(edited)
    const initial = yield* stateOf(other)
    yield* ensure("The second tab did not observe the same single writer after rollback.")(
      initial.owner.owner === before.owner.owner && Eq.equals(initial.record, before.record)
    )
    yield* interruptNext(page)
    yield* edit(page)("3999")
    yield* step(() => page.waitForFunction(() => window.csvObservations.stopped))
    yield* visible(page)("Saving on this device")
    yield* screen(run)(page)("17-interrupted")
    const count = yield* step(() => other.evaluate(() => window.csvObservations.messages.length))
    yield* step(() => page.close())
    yield* step(() => other.waitForFunction((before) => window.csvObservations.messages.length >= before + 3, count))
    yield* reviewed(other)(edited)
    const next = yield* stateOf(other)
    yield* ensure("The successor lost or duplicated the acknowledged edit.")(
      next.owner.owner !== initial.owner.owner && Eq.equals(next.record, before.record)
    )
    yield* verifyEdit(other)
    yield* screen(run)(other)("18-takeover")
    return other
  })

const unsaved = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, Failure> {
  const value = yield* step(() => page.getByLabel("Quantity on hand for SHH-9574", { exact: true }).inputValue())
  yield* ensure("The refused edit was lost or shown as saved.")(
    value === "3999" && !(yield* step(() => page.getByText(savedChoices(2)).isVisible()))
  )
})

/** Chromium goes on using the room it last worked out for up to 30 seconds after the limit changed. */
const limitApplies = "35 seconds"

const refuseSave = Effect.fnUntraced(function* ({
  page,
  origin
}: {
  readonly page: Page
  readonly origin: string
}): Effect.fn.Return<void, Failure> {
  const cdp = yield* step(() => page.context().newCDPSession(page))
  yield* step(() => cdp.send("Storage.overrideQuotaForOrigin", { origin, quotaSize: 1 }))
  const budget = yield* step(() => cdp.send("Storage.getUsageAndQuota", { origin }))
  const reported = yield* storageEstimate(page)
  yield* ensure("Chromium did not expose the one-byte storage limit to the application.")(
    budget.overrideActive && budget.usage > budget.quota && budget.quota === 1 && reported.quota === 1
  )
  yield* Effect.sleep(limitApplies)
  yield* edit(page)("3999")
  yield* visible(page)("Not saved.")
  yield* unsaved(page)
  yield* step(() => cdp.send("Storage.overrideQuotaForOrigin", { origin }))
  yield* Effect.sleep(limitApplies)
  // Detaching a second DevTools session resets Chromium offline emulation. Closing the profile releases it.
  const disconnected = yield* step(() => page.evaluate(() => !navigator.onLine))
  yield* ensure("The quota exercise changed connectivity.")(disconnected)
})

/**
 * A real origin quota below the current usage must keep the unsaved value on screen and preserve the prior commit.
 *
 * @category programs
 */
export const fullDisk = (run: Rehearsal) =>
  Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, Failure> {
    yield* refuseSave({ page, origin: run.origin })
    yield* screen(run)(page)("19-quota")
    yield* press(page)("Reopen last save")
    yield* run.mark("Reopening after quota refusal")
    yield* reviewed(page)(edited)
    yield* verifyEdit(page)
  })

/**
 * Save and time one edit, including the page's acknowledgement.
 *
 * @category programs
 */
export const saveEdit = (run: Rehearsal) =>
  Effect.fnUntraced(function* (page: Page): Effect.fn.Return<number, Failure> {
    const start = yield* Clock.currentTimeMillis
    yield* edit(page)("3846")
    yield* reviewed(page)(edited)
    const elapsed = (yield* Clock.currentTimeMillis) - start
    yield* verifyEdit(page)
    yield* screen(run)(page)("15-edited")
    return elapsed
  })
