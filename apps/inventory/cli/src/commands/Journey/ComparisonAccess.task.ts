/**
 * Who may read the inventory's copy: two organizations that store the same SKU, also while the relay cannot read the
 * changes of one, a member removed while an answer is held, a session that ended, and what the Prepare page says before
 * it knows whether a copy would be kept.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { Page, Request, Route } from "playwright-core"

import { offlineScopeHeader } from "@inventory/access-host/OfflineMember"
import { RelayOutcome } from "@inventory/catalog-domain/Comparison/values/RelayOutcome.value"

import { feedPaths } from "../../../../src/server/ComparisonFeed.data.ts"
import { chooseNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import { relayText } from "../Feed/Feed.rules.ts"
import type { EntryFault } from "./ComparisonFaults.task.ts"
import { changeCost, compared, connected, importOne, insert, verifiedAfter } from "./ComparisonScreens.task.ts"
import type { FeedServices, Stand } from "./ComparisonStand.task.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { hidden, privateCounts, privateIndex, removeMember, setRole } from "./OfflineAccess.task.ts"
import type { Profile } from "./OfflineBrowser.task.ts"
import { switchTo } from "./OfflineCleanup.task.ts"
import { ensure, feedLimit } from "./OfflineProbe.task.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"
import { prepare, press, screen, selectFile, signIn, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"

type Failure = JourneyFailed | StepThrew

const dana = "Dana Whitfield"
const elena = "Elena Sokolova"
const marcus = "Marcus Oyelaran"

/** Prepare the browser for the organization open on the site. Gives the mark the server knows that membership by. */
const preparedMark = (run: Rehearsal) => (page: Page) =>
  Effect.fnUntraced(function* (name: string): Effect.fn.Return<string, Failure> {
    yield* prepare(run)({ page, member: dana, name, signedIn: true })
    const index = yield* privateIndex(page)
    const current = A.findFirst(index.entries, ({ enrollment }) => O.contains(index.active, enrollment.grant))
    if (O.isNone(current)) return yield* JourneyFailed.make({ message: "The prepared membership is not the open one." })
    yield* step(() => page.goto(run.origin))
    return current.value.enrollment.scope
  })

interface Answer {
  readonly status: number
  readonly text: string
  /** Where the next read goes on from. None on a refusal. */
  readonly next: O.Option<string>
}

/** One part of the copy, through the browser's own cache. Only the header names the membership. */
const partRead = Effect.fnUntraced(function* ({
  page,
  mark,
  place
}: {
  readonly page: Page
  readonly mark: string
  readonly place: string
}): Effect.fn.Return<Answer, Failure> {
  const { status, text, handle, offset } = yield* step(() =>
    page.evaluate(
      ({ path, header, mark }) => {
        const request = new XMLHttpRequest()
        request.open("GET", path, false)
        request.setRequestHeader(header, mark)
        request.send()
        return {
          status: request.status,
          text: request.responseText,
          handle: request.getResponseHeader("electric-handle"),
          offset: request.getResponseHeader("electric-offset")
        }
      },
      { path: feedPaths.shape + "?" + place, header: offlineScopeHeader, mark }
    )
  )
  return { status, text, next: O.map(O.fromNullOr(handle), (handle) => `offset=${offset}&handle=${handle}`) }
})

/** The whole copy from the one address everybody starts at. The first answer lacks what changed after it was made. */
const copyRead = (page: Page) =>
  Effect.fnUntraced(function* (mark: string): Effect.fn.Return<Answer, Failure> {
    let answer = yield* partRead({ page, mark, place: "offset=-1" })
    let { text } = answer
    while (O.isSome(answer.next) && !Str.includes('"up-to-date"')(answer.text)) {
      answer = yield* partRead({ page, mark, place: answer.next.value })
      text += answer.text
    }
    return Struct.assign(answer, { text })
  })

/** The marks of one member's two memberships: Example Works is `here`, Sample Supply is `there`. */
interface Marks {
  readonly here: string
  readonly there: string
}

/**
 * The copy comes to hold the item at `own` cost, and no answer on the way holds `other`. Electric hears of a relayed
 * change a moment after PostgreSQL has stored it, so an answer without `own` is asked for again.
 */
const holdsOnly = (read: Effect.Effect<Answer, Failure>) =>
  Effect.fnUntraced(function* (cost: {
    readonly own: string
    readonly other: string
  }): Effect.fn.Return<void, Failure> {
    const held = yield* read.pipe(
      Effect.tap(({ status, text }) =>
        ensure("An organization's copy was refused, or held another organization's cost.")(
          status === 200 && !Str.includes(cost.other)(text)
        )
      ),
      Effect.map(({ text }) => Str.includes(insert.sku)(text) && Str.includes(cost.own)(text)),
      Effect.repeat({ schedule: Schedule.spaced("500 millis"), until: (own) => own }),
      Effect.timeoutOption(feedLimit)
    )
    yield* ensure("An organization's copy did not come to hold its own cost.")(O.isSome(held))
  })

/**
 * One browser asks for the same address as a member of two organizations in turn, and each answer holds that
 * organization's item alone.
 *
 * @category programs
 */
export const twoOrganizations = ({
  run,
  stand,
  admin
}: {
  readonly run: Rehearsal
  readonly stand: Stand
  readonly admin: Page
}) =>
  Effect.fnUntraced(function* (input: {
    readonly cost: string
    readonly owner: Profile
  }): Effect.fn.Return<Marks, Failure, FeedServices | FileSystem.FileSystem | Scope.Scope> {
    const other = "21.07"
    const session = yield* connected(run)(input.owner)
    yield* signIn(run)({ page: session.page, member: elena })
    yield* step(() => session.page.goto(run.origin + "/people"))
    yield* setRole(session.page)({ member: dana, role: "Editor" })
    yield* session.close
    yield* step(() => admin.goto(run.origin))
    yield* switchTo(admin)("Sample Supply")
    yield* importOne(run)(admin)({ name: "stored-elsewhere", sku: insert.sku, cost: O.some(other) })
    yield* stand.relay
    const read = copyRead(admin)
    const there = yield* preparedMark(run)(admin)("16-second-organization")
    yield* holdsOnly(read(there))({ own: other, other: input.cost })
    yield* switchTo(admin)("Example Works")
    const here = yield* preparedMark(run)(admin)("17-first-organization")
    yield* holdsOnly(read(here))({ own: input.cost, other })
    const foreign = yield* read(there)
    yield* ensure("The other organization's copy was given while this one was open.")(
      foreign.status === 403 && Str.isEmpty(foreign.text)
    )
    yield* switchTo(admin)("Sample Supply")
    yield* holdsOnly(read(there))({ own: other, other: input.cost })
    yield* switchTo(admin)("Example Works")
    yield* run.mark("Two organizations read their own copy at one address")
    return { here, there }
  })

/**
 * The relay cannot read one organization's change, or finds it gone. That organization's copy stays as it was last
 * published, and the other takes its own change in the same pass. Once the entry is back, so is the organization.
 *
 * @category programs
 */
export const stopsAlone = ({
  run,
  stand,
  admin
}: {
  readonly run: Rehearsal
  readonly stand: Stand
  readonly admin: Page
}) =>
  Effect.fnUntraced(function* (input: {
    readonly fault: EntryFault
    readonly marks: Marks
    /** What Example Works published last, what it stores next, and what Sample Supply stores beside it. */
    readonly costs: { readonly before: string; readonly here: string; readonly there: string }
  }): Effect.fn.Return<void, Failure, FeedServices> {
    const { fault, marks, costs } = input
    const read = copyRead(admin)
    yield* changeCost(run)(admin)(costs.here)
    const { mend } = yield* stand.database.harmEntry({ cost: costs.here, fault })
    yield* switchTo(admin)("Sample Supply")
    yield* changeCost(run)(admin)(costs.there)
    const outcomes = yield* stand.pass
    const [stopped, others] = A.partition(outcomes, (outcome) =>
      RelayOutcome.guards.Stopped(outcome) ? Result.succeed(outcome.reason) : Result.fail(outcome.kind)
    )
    yield* ensure(`One organization alone was to stop (${fault}). ${relayText(outcomes)}`)(
      Eq.equals(stopped, [fault]) && Eq.equals(others, ["Current"])
    )
    yield* holdsOnly(read(marks.there))({ own: costs.there, other: costs.here })
    yield* switchTo(admin)("Example Works")
    yield* holdsOnly(read(marks.here))({ own: costs.before, other: costs.here })
    yield* mend
    yield* stand.relay
    yield* holdsOnly(read(marks.here))({ own: costs.here, other: costs.there })
    yield* run.mark(`One organization stopped alone (${fault})`)
  })

/**
 * The browser of a member whose session has ended still holds its cookie, and gets nothing of the copy it could read a
 * moment before.
 *
 * @category programs
 */
export const sessionEnded = ({
  run,
  stand,
  admin
}: {
  readonly run: Rehearsal
  readonly stand: Stand
  readonly admin: Page
}) =>
  Effect.fnUntraced(function* (input: {
    readonly mark: string
    readonly cost: { readonly own: string; readonly other: string }
  }): Effect.fn.Return<{ readonly status: number }, Failure> {
    const read = copyRead(admin)(input.mark)
    yield* holdsOnly(read)(input.cost)
    yield* stand.database.endSessions
    const { status, text } = yield* read
    yield* ensure("The copy was given to a session that had ended.")(status === 401 && Str.isEmpty(text))
    yield* run.mark("A session that ended reads nothing")
    return { status }
  })

const isLiveRead = (address: string): boolean => {
  const { pathname, searchParams } = new URL(address)
  return pathname === feedPaths.shape && searchParams.get("live") === "true"
}

/**
 * The next live read of the page, once the page has also checked the answer before it. Electric holds a live read for
 * about 20 seconds, so this one has just begun. The page asks for the next read first and for the log's place after
 * it. A member removed between the two is refused the log's place, and the page then drops the read by itself.
 */
const nextHeldRead = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<Request, Failure> {
  let ended = false
  const { held } = yield* Effect.all(
    {
      held: step(() => page.waitForRequest((request) => ended && isLiveRead(request.url()))),
      checked: step(() =>
        page.waitForResponse((response) => {
          if (isLiveRead(response.url())) ended = true
          return ended && response.ok() && new URL(response.url()).pathname === feedPaths.head
        })
      )
    },
    { concurrency: "unbounded" }
  )
  return held
})

/**
 * A member is removed while the site holds an answer to them. The change that ends the wait is refused, the open page
 * never shows it, and opening the page again removes what the browser kept.
 *
 * @category programs
 */
export const removedWhileHeld = ({
  run,
  stand,
  admin
}: {
  readonly run: Rehearsal
  readonly stand: Stand
  readonly admin: Page
}) =>
  Effect.fnUntraced(function* (
    member: Profile
  ): Effect.fn.Return<{ readonly status: number }, Failure, FeedServices | Scope.Scope> {
    const session = yield* connected(run)(member)
    const { page } = session
    yield* prepare(run)({ page, member: marcus, name: "13-member" })
    yield* session.navigate
    yield* visible(page)(chooseNote)
    yield* selectFile(page)(run.clean)
    yield* verifiedAfter(page)("")
    yield* compared(page)({ ready: 23, decide: 1, already: 1, pending: 0 })
    yield* screen(run)(page)("14-member-review")
    yield* step(() => admin.goto(run.origin + "/people"))
    yield* step(() => admin.getByRole("button", { name: "Remove " + marcus, exact: true }).waitFor())
    const held = yield* nextHeldRead(page)
    let answered = false
    page.on("response", (response) => {
      if (response.request() === held) answered = true
    })
    yield* removeMember(run)(admin)(marcus)
    yield* ensure("The held read was answered before the inventory changed.")(!answered)
    yield* changeCost(run)(admin)("19.15")
    yield* stand.relay
    const answer = yield* step(() => held.response())
    if (answer === null) return yield* JourneyFailed.make({ message: "The held read ended without an answer." })
    const text = yield* step(() => answer.text())
    yield* ensure("The held answer was released to a removed member.")(
      answer.status() === 403 && !Str.includes(insert.sku)(text)
    )
    yield* ensure("The page still open for the removed member showed the change.")(
      (yield* step(() => page.getByText("$19.15").count())) === 0
    )
    // An open page asks about access again when it is focused, reconnected or opened again, not when the feed refuses.
    yield* session.navigate
    yield* hidden(page)(/This membership ended/)
    const kept = yield* privateCounts(page)
    yield* ensure("The removed member's browser still held a copy.")(
      kept.enrolled === 0 && kept.files === 0 && kept.databases === 0
    )
    yield* screen(run)(page)("15-removed")
    yield* session.close
    return { status: answer.status() }
  })

/**
 * The Prepare page asks for no consent before it can say what the browser would keep, and offers to ask again when
 * the question fails.
 *
 * @category programs
 */
export const prepareCases = (run: Rehearsal) =>
  Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, Failure> {
    let asked = O.none<Route>()
    yield* step(() =>
      page.route(
        "**" + feedPaths.available,
        (route) => {
          asked = O.some(route)
        },
        { times: 1 }
      )
    )
    const consent = page.getByRole("button", { name: "Prepare this browser", exact: true })
    yield* step(() => page.goto(run.origin + "/prepare-offline-import"))
    const checking = page.getByRole("button", { name: "Checking what this browser would keep…", exact: true })
    yield* step(() => checking.waitFor())
    yield* ensure("The page let the member press on before it knew what the browser would keep.")(
      (yield* step(() => checking.isDisabled())) && (yield* step(() => consent.count())) === 0
    )
    yield* screen(run)(page)("00-checking-the-feed")
    if (O.isNone(asked))
      return yield* JourneyFailed.make({ message: "The page did not ask whether a feed is offered." })
    const route = asked.value
    yield* step(() => route.abort())
    yield* visible(page)("The app could not find out what this browser would keep.")
    yield* ensure("The page let the member prepare after the question failed.")(
      (yield* step(() => consent.count())) === 0
    )
    yield* screen(run)(page)("00-check-failed")
    yield* press(page)("Check again")
    yield* visible(page)("It will also keep a copy of the organization’s stored items, with their costs and vendors")
    yield* step(() => consent.waitFor())
    yield* screen(run)(page)("00-asked-again")
  })
