/**
 * Whose work a shared draft is. A member who became a viewer, a check of access without an answer, an ended session,
 * another account and another active organization send nothing of it, and a removed member's copy goes while another membership's stays.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { BrowserContext, Page, Request } from "playwright-core"

import { deliveryWords } from "../../../../src/web/Offline/SharedWords.data.ts"
import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { hidden, privateCounts, removeMember, setRole } from "./OfflineAccess.task.ts"
import type { Profile, Session } from "./OfflineBrowser.task.ts"
import { switchTo } from "./OfflineCleanup.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { prepare, press, screen, selectFile, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"
import { lostFile } from "./SharingLost.task.ts"
import { purposeOf } from "./SharingRequest.rules.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import {
  allArrived,
  anotherTab,
  choiceSays,
  chosenOffline,
  opened,
  people,
  preparedProfile,
  readsQuantity,
  reopenedOffline,
  sampleCopy,
  sharedDraft,
  sharedNow,
  typeQuantity
} from "./SharingScreens.task.ts"
import { decided, fileShows, oneImport, sharedFile } from "./SharingStore.task.ts"

type Failure = JourneyFailed | StepThrew

const fileName = "ownership.csv"
const otherAccount = "other-account.csv"
const otherOrganization = "other-organization.csv"
const ended = /This membership ended\./
const withoutCopy = /This membership ended\.|This browser is not prepared\.|Another tab checked access again/
const paused = /Sending is paused because your access changed\./

/** Count the requests this browser sends from now on that would put work of a draft on the site. */
const workSent = (context: BrowserContext) =>
  Effect.sync(() => {
    const counted = { sent: 0 }
    context.on("request", (event: Request) => {
      const purpose = purposeOf({ method: event.method(), url: new URL(event.url()), body: event.postData() })
      if (A.contains(["Begin", "Piece", "Finish", "Match", "Edit", "Withdraw", "TakeBack"], purpose)) counted.sent++
    })
    return (when: string) =>
      Effect.suspend(() => ensure(`${when}, the page sent ${counted.sent} requests with work.`)(counted.sent === 0))
  })

const recheck = "/api/auth/offline-import"

/** Go online and wait for the server's answer on access, which is what decides whether anything may be sent. */
const checkedAgain = ({ page, reconnect }: Pick<Session, "page" | "reconnect">) =>
  Effect.all(
    {
      answer: step(() => page.waitForResponse((response) => new URL(response.url()).pathname === recheck)),
      network: reconnect
    },
    { concurrency: "unbounded" }
  ).pipe(Effect.asVoid)

const readsPaused = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, Failure> {
  yield* visible(page)(paused)
  yield* visible(page)("Read only")
  yield* readsQuantity(page)({ sku: "GZN-1338", value: "290" })
  const disabled = yield* step(() => page.getByLabel("Quantity on hand for GZN-1338", { exact: true }).isDisabled())
  yield* ensure("A viewer can still change the offline draft.")(disabled)
})

/** What one drill hands to the next. */
interface Members {
  readonly session: Session
  readonly dana: Page
}

/** Make a choice in a page opened without a network, so that it waits and nothing of it was tried. */
const waitingChoice = (session: Session) =>
  Effect.fnUntraced(function* (input: {
    readonly sku: string
    readonly value: string
    readonly label: string
  }): Effect.fn.Return<void, Failure> {
    const { page } = session
    yield* reopenedOffline(session)
    yield* typeQuantity(page)(input)
    yield* choiceSays(page)({ choice: input.label, word: deliveryWords.Unsent.word })
    yield* visible(page)("Saved on this device · 1 choice without an answer from the import")
  })

const pausedElsewhere = (stand: SharingStand) =>
  Effect.fnUntraced(function* (context: BrowserContext): Effect.fn.Return<void, Failure, Scope.Scope> {
    const tab = yield* anotherTab(stand)(context)
    yield* step(() => tab.goto(stand.run.origin + "/offline-import/"))
    yield* readsPaused(tab)
    yield* step(() => tab.close())
  })

const viewer = (stand: SharingStand) =>
  Effect.fnUntraced(function* ({ session, dana }: Members): Effect.fn.Return<void, Failure, Scope.Scope> {
    const { page, context } = session
    const { run, store } = stand
    yield* waitingChoice(session)({ sku: "GZN-1338", value: "290", label: "Quantity on hand, row 3: 290" })
    yield* step(() => dana.goto(run.origin + "/people"))
    yield* setRole(dana)({ member: people.marcus, role: "Viewer" })
    const nothingSent = yield* workSent(context)
    yield* checkedAgain(session)
    yield* readsPaused(page)
    yield* screen(run)(page)("70-viewer")
    yield* step(() => page.reload())
    yield* readsPaused(page)
    yield* pausedElsewhere(stand)(context)
    yield* setRole(dana)({ member: people.marcus, role: "Editor" })
    yield* checkedAgain({ page, reconnect: step(() => page.reload()).pipe(Effect.asVoid) })
    yield* readsPaused(page)
    yield* pausedElsewhere(stand)(context)
    // The other tab hid the draft here, as every online opening does.
    yield* step(() => page.reload())
    yield* readsPaused(page)
    yield* screen(run)(page)("71-editor-again")
    yield* nothingSent("Before Resume sharing was pressed")
    const { edits } = yield* sharedFile(store)(fileName)
    yield* ensure("The import changed while sharing was paused.")(edits === 1)
    yield* press(page)("Resume sharing")
    yield* allArrived(page)(2)
    yield* step(() => page.getByText("Read only", { exact: true }).waitFor({ state: "hidden" }))
    yield* fileShows(store)({ fileName, what: "A choice after Resume", enough: (file) => file.edits === 2 })
  })

// The empty page names the sample it takes, so only the files of the drills and their rows count.
const showsNothingOf = (page: Page) =>
  Effect.fnUntraced(function* (...files: ReadonlyArray<string>): Effect.fn.Return<void, Failure> {
    const text = yield* step(() => page.locator("body").innerText())
    yield* ensure(`${A.join(files, " or ")} is on screen for someone who must not see it.`)(
      !A.some([...files, "SHH-9574", "Oak Foam Insert"], (words) => Str.includes(words)(text))
    )
  })

/** Require the page's reason for hiding a draft, and that nothing of the draft is on screen, its file name included. */
const hidesDraft = (page: Page) => (input: { readonly file: string; readonly words: RegExp }) =>
  hidden(page)(input.words).pipe(Effect.andThen(showsNothingOf(page)(input.file)))

const keepsOnly = (page: Page) => (expected: { readonly enrolled: number; readonly files: number }) =>
  privateCounts(page).pipe(
    Effect.flatMap((now) =>
      ensure(`This device holds ${now.files} files, ${now.databases} databases and ${now.enrolled} memberships.`)(
        now.files === expected.files && now.databases === expected.files && now.enrolled === expected.enrolled
      )
    )
  )

// The server never answers whether the member may still share. Nothing goes and nothing is deleted until it does.
const unanswered = (stand: SharingStand) =>
  Effect.fnUntraced(function* (session: Session): Effect.fn.Return<void, Failure> {
    const { page, context } = session
    const { run, store } = stand
    const label = "Quantity on hand, row 4: 2400"
    yield* waitingChoice(session)({ sku: "NMN-3238", value: "2400", label })
    const nothingSent = yield* workSent(context)
    const withheld = { requests: 0 }
    const withhold = () => {
      withheld.requests++
    }
    yield* step(() => context.route("**" + recheck, withhold))
    yield* session.reconnect
    yield* hidesDraft(page)({ file: fileName, words: /Connect to check access/ })
    yield* ensure("The page asked for no access.")(withheld.requests > 0)
    yield* keepsOnly(page)({ enrolled: 1, files: 1 })
    const { locked } = yield* privateCounts(page)
    yield* ensure("A check without an answer did not lock the draft.")(locked === 1)
    yield* nothingSent("Without an answer on access")
    yield* screen(run)(page)("72-unanswered")
    yield* step(() => context.unroute("**" + recheck, withhold))
    yield* press(page)("Check access online")
    yield* allArrived(page)(3)
    yield* fileShows(store)({
      fileName,
      what: "The waiting choice once access was confirmed",
      enough: (file) => file.edits === 3 && decided({ file, row: "row-4", text: '"2400"' })
    })
  })

// The session ends, and another person signs in and prepares the same browser. Marcus's waiting choice stays put.
const anotherAccount = (stand: SharingStand) =>
  Effect.fnUntraced(function* (session: Session): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { page, context } = session
    const { run, store } = stand
    yield* waitingChoice(session)({ sku: "ZMQ-7740", value: "1000", label: "Quantity on hand, row 5: 1000" })
    yield* step(() => context.clearCookies())
    const nothingSent = yield* workSent(context)
    yield* checkedAgain(session)
    yield* hidesDraft(page)({ file: fileName, words: /locked/ })
    yield* keepsOnly(page)({ enrolled: 1, files: 1 })
    yield* screen(run)(page)("73-session-ended")
    const site = yield* anotherTab(stand)(context)
    yield* prepare(run)({ page: site, member: people.elena, name: "73-elena", sharing: true })
    yield* step(() => page.reload())
    yield* visible(page)("Choose a synthetic CSV")
    yield* showsNothingOf(page)(fileName)
    yield* nothingSent("With another account signed in")
    const theirs = yield* sampleCopy(run)({ name: otherAccount })
    yield* selectFile(page)(theirs)
    yield* visible(page)(sharedNow)
    yield* screen(run)(page)("74-elena-shared")
    const { organizationId } = yield* oneImport(store)(otherAccount)
    const kept = yield* sharedFile(store)(fileName)
    yield* ensure("Work went to the wrong organization.")(organizationId === "org_northline" && kept.edits === 3)
    // Her own file stands in the list, so the list has been read when the files of the other organization are missed.
    yield* step(() => site.goto(run.origin + "/import"))
    yield* visible(site)(otherAccount)
    yield* showsNothingOf(site)(fileName, lostFile)
    yield* screen(run)(site)("74-elena-list")
    yield* step(() => context.clearCookies())
    yield* prepare(run)({ page: site, member: people.marcus, name: "75-marcus-back", sharing: true })
    yield* step(() => site.close())
    yield* step(() => page.reload())
    yield* allArrived(page)(4)
    yield* fileShows(store)({
      fileName,
      what: "The waiting choice of the member who came back",
      enough: (file) => file.edits === 4 && decided({ file, row: "row-5", text: '"1000"' })
    })
  })

const anotherOrganization = Effect.fnUntraced(function* (
  stand: SharingStand
): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
  const { run, store } = stand
  const profile: Profile = yield* preparedProfile(stand)({ member: people.dana, name: "76-dana" })
  const path = yield* sampleCopy(run)({ name: otherOrganization })
  const chosen = yield* chosenOffline(stand)({ profile, path })
  yield* visible(chosen.page)("Saved on this device · Pending actions 0")
  yield* chosen.close
  const session = yield* opened(stand)({ profile, offline: false })
  const { page, context } = session
  const nothingSent = yield* workSent(context)
  yield* step(() => page.goto(run.origin))
  yield* switchTo(page)("Sample Supply")
  const offline = yield* anotherTab(stand)(context)
  yield* step(() => offline.goto(run.origin + "/offline-import/"))
  yield* hidesDraft(offline)({ file: otherOrganization, words: /changed|locked/ })
  yield* screen(run)(offline)("76-other-organization-active")
  yield* nothingSent("With another organization active")
  const { uploads, drafts } = yield* sharedFile(store)(otherOrganization)
  yield* ensure("A file reached the site while another organization was active.")(
    uploads === 0 && A.isReadonlyArrayEmpty(drafts)
  )
  yield* switchTo(page)("Example Works")
  yield* press(offline)("Check access online")
  yield* visible(offline)(sharedNow)
  const { organizationId } = yield* oneImport(store)(otherOrganization)
  yield* ensure("The file went to the organization that was active before.")(organizationId === "org_prairie")
  yield* session.close
})

const removal = (stand: SharingStand) =>
  Effect.fnUntraced(function* ({ session, dana }: Members): Effect.fn.Return<void, Failure, Scope.Scope> {
    const { page, context } = session
    const { run } = stand
    // Only tabs opened without a network can both show the draft: an online opening hides it in the other tab.
    yield* reopenedOffline(session)
    yield* readsQuantity(page)({ sku: "ZMQ-7740", value: "1000" })
    const second = yield* anotherTab(stand)(context)
    yield* step(() => second.goto(run.origin + "/offline-import/"))
    yield* readsQuantity(second)({ sku: "ZMQ-7740", value: "1000" })
    yield* step(() => dana.goto(run.origin + "/people"))
    yield* removeMember(run)(dana)(people.marcus)
    yield* session.reconnect
    // At least one tab asks for access as the network returns. A tab that hears of the other's check first hides the
    // draft and asks nothing. The one that is answered says that the membership ended, and removes the copy.
    yield* Effect.raceFirst(visible(page)(ended), visible(second)(ended))
    yield* hidesDraft(page)({ file: fileName, words: withoutCopy })
    yield* hidesDraft(second)({ file: fileName, words: withoutCopy })
    yield* screen(run)(page)("77-removed-first-tab")
    yield* keepsOnly(second)({ enrolled: 1, files: 1 })
    yield* screen(run)(second)("77-removed-member")
    yield* step(() => second.close())
    yield* step(() => context.clearCookies())
    yield* prepare(run)({ page, member: people.elena, name: "78-elena-back", sharing: true })
    yield* step(() => page.goto(run.origin + "/offline-import/"))
    yield* readsQuantity(page)({ sku: "SHH-9574", value: "3845" })
    yield* screen(run)(page)("78-elena-kept")
  })

/**
 * Change who may share a draft while its choices wait, and end with the removal of its member.
 *
 * @category programs
 */
export const ownership = (stand: SharingStand) =>
  Effect.fn("journey.sharing.ownership")(function* (
    dana: Page
  ): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { session } = yield* sharedDraft(stand)({ member: people.marcus, name: "70-ownership", fileName })
    yield* viewer(stand)({ session, dana })
    yield* unanswered(stand)(session)
    yield* anotherAccount(stand)(session)
    yield* anotherOrganization(stand)
    yield* removal(stand)({ session, dana })
    yield* session.close
  })
