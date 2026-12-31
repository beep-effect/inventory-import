/**
 * The faults of the inventory feed, each put in while a person's offline review is open with an unsent edit. Only the
 * copy may be replaced, and the review says that the inventory is verified only when it is.
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import type { Page } from "playwright-core"

import { chooseNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import type { ShapeAnswers } from "./ComparisonScreens.task.ts"
import {
  answeredUntil,
  changeCost,
  compared,
  connected,
  costsShown,
  editKept,
  importOne,
  insert,
  insertWaits,
  label,
  onlyFeedTraffic,
  shapeAnswers,
  stillVerifiedAt,
  verifiedAfter,
  verifiedBefore
} from "./ComparisonScreens.task.ts"
import type { FeedServices, Stand } from "./ComparisonStand.task.ts"
import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import type { Profile, Session } from "./OfflineBrowser.task.ts"
import { askedAgain, ensure } from "./OfflineProbe.task.ts"
import { disconnected } from "./OfflineRecovery.task.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"
import { cold, edit, prepare, screen, selectFile, visible } from "./OfflineScreens.task.ts"

type Failure = JourneyFailed | StepThrew

/** The member who stores the inventory and reviews the file. */
const dana = "Dana Whitfield"
const agreed = { ready: 24, decide: 0, already: 1, pending: 0 }
const differing = { ready: 23, decide: 1, already: 1, pending: 0 }
const typed = "3846"

/** What a drill works on: the site, its administrator's page and the reader's page. */
interface Drill {
  readonly run: Rehearsal
  readonly stand: Stand
  readonly admin: Page
}

type Relayed = Effect.Success<Stand["relay"]>

/** The reader's copy is verified again after `since`, at `cost`. */
const verifiedAt = (page: Page) =>
  Effect.fnUntraced(function* (input: {
    readonly since: string
    readonly cost: string
  }): Effect.fn.Return<string, Failure> {
    yield* costsShown(page)(input.cost)
    const time = yield* verifiedAfter(page)(input.since)
    yield* compared(page)(differing)
    return time
  })

/**
 * The file reviewed against a verified copy, first with every row agreeing or new, then with one stored cost that the
 * relay has not carried yet, then with that cost carried.
 *
 * @category programs
 */
export const comparisonCases = ({ run, stand, admin }: Drill) =>
  Effect.fnUntraced(function* (reader: Profile): Effect.fn.Return<
    {
      readonly page: Session
      readonly before: Relayed
      readonly verified: string
      readonly figures: {
        readonly outbox: { readonly afterImport: number; readonly afterRelay: number; readonly held: number }
        readonly relayMs: { readonly first: number; readonly second: number }
        readonly firstSyncMs: number
        readonly row: string
      }
    },
    Failure,
    FeedServices | FileSystem.FileSystem | Scope.Scope
  > {
    yield* importOne(run)(admin)({ name: "stored-as-filed", sku: label.sku, cost: O.none() })
    const afterImport = yield* stand.outbox
    yield* ensure("An import left nothing for the relay.")(afterImport > 0)
    const first = yield* stand.relay
    const afterRelay = yield* stand.outbox
    yield* ensure("The relay did not prune what the copy holds.")(afterRelay === 0)
    yield* run.mark("First pass of the relay")

    const session = yield* connected(run)(reader)
    const { page } = session
    yield* prepare(run)({ page, member: dana, name: "02-prepared" })
    yield* session.navigate
    yield* visible(page)(chooseNote)
    yield* reader.start
    const start = yield* Clock.currentTimeMillis
    yield* selectFile(page)(run.clean)
    const control = yield* verifiedAfter(page)("")
    const firstSyncMs = (yield* Clock.currentTimeMillis) - start
    yield* compared(page)(agreed)
    yield* screen(run)(page)("03-control")

    yield* importOne(run)(admin)({ name: "stored-dearer", sku: insert.sku, cost: O.some("13.45") })
    const stored = yield* Clock.currentTimeMillis
    yield* compared(page)({ ...agreed, pending: 24 })
    const waits = yield* insertWaits(page)
    yield* ensure("The row whose stored cost changed does not wait for the inventory check.")(waits)
    yield* ensure("The control was not verified before the change.")(Date.parse(control) < stored)
    const last = yield* verifiedBefore(page)(stored)
    const held = yield* stand.outbox
    yield* ensure("The change was relayed although the relay was held back.")(held > 0)
    yield* screen(run)(page)("04-relay-held")
    yield* stillVerifiedAt(page)(last)

    const second = yield* stand.relay
    const verified = yield* verifiedAt(page)({ since: last, cost: "13.45" })
    const row = yield* costsShown(page)("13.45")
    yield* screen(run)(page)("05-needs-a-decision")
    return {
      page: session,
      before: second,
      verified,
      figures: {
        outbox: { afterImport, afterRelay, held },
        relayMs: { first: first.ms, second: second.ms },
        firstSyncMs,
        row
      }
    }
  })

/**
 * The relay breaks between PostgreSQL's commit and D1's acknowledgment. The next pass is handed the change again, as a
 * relay that had lost its place would be, and writes nothing to the item it already holds.
 */
const crash = ({ run, stand, admin }: Drill) =>
  Effect.fnUntraced(function* (input: {
    readonly page: Page
    readonly before: Relayed
    readonly since: string
  }): Effect.fn.Return<string, Failure, FeedServices> {
    const changed = { sku: insert.sku, cost: "14.55" }
    yield* changeCost(run)(admin)(changed.cost)
    yield* stand.crash(input.before)
    const waiting = yield* stand.outbox
    const committed = yield* stand.copied(changed)
    yield* ensure("The crash did not fall between the copy's commit and its acknowledgment.")(
      waiting > 0 && committed.length === 1
    )
    yield* stand.replay(input.before)
    const left = yield* stand.outbox
    const copied = yield* stand.copied(changed)
    yield* ensure("The replayed change was written a second time, or was not pruned.")(
      left === 0 && Eq.equals(copied, committed)
    )
    const time = yield* verifiedAt(input.page)({ since: input.since, cost: changed.cost })
    yield* editKept(input.page)(typed)
    yield* screen(run)(input.page)("06-after-crash")
    return time
  })

/**
 * A cost that is stored and relayed during a fault or right after it: the copy comes back with it, and the unsent edit
 * is still there. `fault` is handed the change, to make it where it belongs.
 */
const recovers = ({ run, stand, admin }: Drill) =>
  Effect.fnUntraced(function* (input: {
    readonly page: Page
    readonly since: string
    readonly cost: string
    readonly name: string
    readonly fault: (change: Effect.Effect<void, Failure, FeedServices>) => Effect.Effect<void, Failure, FeedServices>
  }): Effect.fn.Return<string, Failure, FeedServices> {
    const change = run
      .mark(input.name + "-injected")
      .pipe(Effect.andThen(changeCost(run)(admin)(input.cost)), Effect.andThen(stand.relay), Effect.asVoid)
    yield* input.fault(change)
    const time = yield* verifiedAt(input.page)(input)
    yield* editKept(input.page)(typed)
    yield* screen(run)(input.page)(input.name)
    return time
  })

/** The copy misses one cost, with the count unchanged. The browser never calls it verified, and the relay rebuilds. */
const missedUpdate = ({ run, stand, admin }: Drill) =>
  Effect.fnUntraced(function* (input: {
    readonly reader: Profile
    readonly older: string
  }): Effect.fn.Return<
    { readonly session: Session; readonly time: string; readonly answers: Effect.Effect<ShapeAnswers> },
    Failure,
    FeedServices | Scope.Scope
  > {
    const { reader, older } = input
    const cost = "17.85"
    // The review is closed from here until it opens again without a network.
    const closed = yield* Clock.currentTimeMillis
    yield* changeCost(run)(admin)(cost)
    yield* stand.relay
    yield* stand.missUpdate({ sku: insert.sku, cost, older })
    const session = yield* disconnected(run)(reader)
    const { page } = session
    yield* cold(session)(/Inventory last verified/)
    const since = yield* verifiedBefore(page)(closed)
    yield* costsShown(page)(older)
    yield* editKept(page)(typed)
    yield* screen(run)(page)("09-reopened-offline")

    const answers = yield* shapeAnswers(session.context)
    yield* session.reconnect
    yield* answeredUntil(answers)({
      enough: ({ fresh }) => fresh >= 2,
      message: "The browser did not read a copy with a wrong digest again from its start."
    })
    // The copy has been refused by now. What the page shows may still be from before it.
    yield* askedAgain(page)
    yield* stillVerifiedAt(page)(since)
    yield* costsShown(page)(older)
    yield* editKept(page)(typed)
    yield* screen(run)(page)("10-digest-refused")

    yield* stand.relay
    const time = yield* verifiedAt(page)({ since, cost })
    yield* editKept(page)(typed)
    yield* screen(run)(page)("11-rebuilt")
    return { session, time, answers }
  })

/**
 * Every fault in turn, on the review that `comparisonCases` left open. The reader's session is closed at the end.
 *
 * @category programs
 */
export const faultCases = (drill: Drill) =>
  Effect.fnUntraced(function* (input: {
    readonly reader: Profile
    readonly session: Session
    readonly before: Relayed
    readonly verified: string
  }): Effect.fn.Return<
    {
      readonly restarted: ShapeAnswers
      readonly slotLost: ShapeAnswers
      readonly answers: ShapeAnswers
      readonly traffic: Effect.Success<Profile["counts"]>
    },
    Failure,
    FeedServices | Scope.Scope
  > {
    const { reader, session, before, verified } = input
    const { page } = session
    const { stand } = drill
    yield* edit(page)(typed)
    yield* editKept(page)(typed)
    const afterCrash = yield* crash(drill)({ page, before, since: verified })
    const reads = yield* shapeAnswers(session.context)
    const afterRestart = yield* recovers(drill)({
      page,
      since: afterCrash,
      cost: "15.65",
      name: "07-electric-restarted",
      fault: stand.restartElectric
    })
    const restarted = yield* reads
    yield* recovers(drill)({
      page,
      since: afterRestart,
      cost: "16.75",
      name: "08-slot-lost",
      fault: stand.loseSlot
    })
    const slotLost = yield* reads
    // A restart goes on from the browser's place. Without its slot Electric missed changes, so that place is refused.
    yield* ensure("After the lost slot the browser did not read the copy again from the start.")(
      slotLost.refetch > restarted.refetch && slotLost.fresh > restarted.fresh
    )
    yield* session.close
    const rebuilt = yield* missedUpdate(drill)({ reader, older: "16.75" })
    // Unlike a copy with a wrong digest, which the browser drops with its place, this one is still being read.
    const refetches = (yield* rebuilt.answers).refetch
    yield* recovers(drill)({
      page: rebuilt.session.page,
      since: rebuilt.time,
      cost: "18.95",
      name: "12-inventory-replaced",
      fault: (change) => Effect.andThen(stand.database.renewSource, change)
    })
    yield* answeredUntil(rebuilt.answers)({
      enough: ({ refetch }) => refetch > refetches,
      message: "The place in the replaced copy was not refused."
    })
    const traffic = yield* onlyFeedTraffic(reader)
    yield* rebuilt.session.close
    return { restarted, slotLost, answers: yield* rebuilt.answers, traffic }
  })
