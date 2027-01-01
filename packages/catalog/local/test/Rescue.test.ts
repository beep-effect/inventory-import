/**
 * The browser refuses to store a change. The worker makes room and tries once more before it answers. Nothing else
 * writes meanwhile, and what the person saved is never the price.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import * as TestClock from "effect/testing/TestClock"

import type { DatabaseFailure } from "@beep/pglite/Database"

import { Command, Reply, SharingCommand } from "@inventory/catalog-local/Draft"

import { DraftDeliveryMemory } from "../src/internal/draftDeliveryMemory.ts"
import type { Asked, FeedServer } from "./feedServer.ts"
import { headAt, itemMessage, markerMessage, stored, until, upToDate } from "./feedServer.ts"
import type { DiskShape } from "./fullDisk.ts"
import { Disk, onDisk } from "./fullDisk.ts"
import type { Failure, Running, Services, Tab } from "./ownedTabs.ts"
import { compare, denied, isVerified, oak, open, running } from "./ownedTabs.ts"
import { draftId, draftSource, typesQuantity } from "./savedDraft.ts"
import type { Device } from "./sharedDevice.ts"
import { sends, shares, stages, types } from "./sharedDevice.ts"

const read = Command.cases.Read.make({})
const rescued = ["discard", "giveUpReserve", "open Writing"]
/** What the worker does when the browser did not say that the disk was full: the reserve stays. */
const reopened = ["discard", "open Writing"]

interface Begun extends Running {
  readonly disk: DiskShape
}

/** Two tabs over a stored file nobody edited yet, on a disk with room and a reserve. */
const begun = Effect.fnUntraced(function* (
  offered: Parameters<typeof running>[0]
): Effect.fn.Return<Begun, Failure, Services | Disk> {
  const disk = yield* Disk
  const tabs = yield* running(offered)
  const source = yield* draftSource
  const staged = yield* tabs.first.ask(Command.cases.Stage.make({ source }))
  expect(Reply.guards.Saved(staged)).toBe(true)
  expect(disk.steps.current).toEqual(["keepReserve"])
  MutableRef.set(disk.steps, [])
  return { ...tabs, disk }
})

/** What a tab reads: the revision, and how many choices the draft holds. */
const draftIn = Effect.fnUntraced(function* (
  tab: Tab
): Effect.fn.Return<O.Option<{ readonly revision: number; readonly choices: number }>, Failure> {
  const reply = yield* tab.ask(read)
  expect(Reply.guards.Saved(reply)).toBe(true)
  return O.liftPredicate(reply, Reply.guards.Saved).pipe(
    O.flatMap(({ draft }) => draft),
    O.map(({ pending, revision }) => ({ revision, choices: pending.length }))
  )
})

/** Why a request changed nothing, or nothing when it was carried out. */
const reasonOf = (reply: Reply) => (Reply.guards.Failed(reply) ? O.some(reply.because) : O.none())

/** Five minutes in which whatever would be asked of the server has time to go. */
const asksNothing = Effect.fnUntraced(function* (server: FeedServer): Effect.fn.Return<void> {
  for (const _ of A.range(1, 5)) {
    yield* TestClock.adjust("1 minute")
    yield* Effect.yieldNow.pipe(Effect.repeat({ times: 50 }))
  }
  const request = yield* Queue.poll(server.asked)
  assertNone(request)
})

/** Gives the owner a complete copy with one item, and answers its next request, which waits for a change. */
const copied = Effect.fnUntraced(function* (input: {
  readonly request: Asked
  readonly tabs: Running
  readonly cost: string
  readonly position: number
}): Effect.fn.Return<Asked, Failure, Services> {
  const { cost, position, request, tabs } = input
  const fields = stored([oak, cost])
  const marker = yield* markerMessage({ items: [fields], position })
  MutableRef.set(tabs.server.head, headAt(position))
  request.answer({ messages: [itemMessage({ fields }), marker, upToDate], offset: `${position}_0` })
  return yield* tabs.server.next
})

const costOf = (reply: Reply): ReadonlyArray<string> =>
  Reply.guards.Compared(reply) ? A.map(reply.items, ({ unitCost }) => BigDecimal.format(unitCost)) : []

it.layer(open(onDisk("Writing")))("A change on a full disk", (it) => {
  // Breaks without the second try, when the reserve is given up after the opening, and when it is made again at once.
  it.effect(
    "is saved once with the room of the reserve, before anyone is answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const { disk, discover, first, second } = yield* begun({})
      MutableRef.set(disk.full, true)
      const answer = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(Reply.guards.Saved(answer)).toBe(true)
      const seen = yield* draftIn(second)
      expect(seen).toEqual(O.some({ revision: 1, choices: 1 }))
      expect(disk.steps.current).toEqual(rescued)
      const access = yield* discover
      expect(access).toBe("Writing")
    })
  )
})

it.layer(open(onDisk("Writing")))("A change that finds no room", (it) => {
  // Breaks when the reason is lost, when a refused disk closes the last save for a reader, when a question or an edit
  // that is out of date spends the reserve, and when a later change is not tried again.
  it.effect(
    "is answered as full, the last save stays readable, and the next change is tried again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const { disk, discover, first, second } = yield* begun({})
      MutableRef.set(disk.full, true)
      MutableRef.set(disk.reserve, false)
      const answer = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(reasonOf(answer)).toEqual(O.some("Full"))
      expect(disk.steps.current).toEqual(rescued)
      const last = yield* draftIn(second)
      expect(last).toEqual(O.some({ revision: 0, choices: 0 }))
      const reading = yield* discover
      expect(reading).toBe("Reading")
      const stale = yield* second.ask(typesQuantity({ revision: 7, value: "3998" }))
      expect(reasonOf(stale)).toEqual(O.some("Refused"))
      expect(disk.steps.current).toEqual([...rescued, "open Reading"])
      MutableRef.set(disk.full, false)
      const retried = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(Reply.guards.Saved(retried)).toBe(true)
      const seen = yield* draftIn(second)
      expect(seen).toEqual(O.some({ revision: 1, choices: 1 }))
      const writing = yield* discover
      expect(writing).toBe("Writing")
    })
  )
})

it.layer(open(onDisk("Writing")))("The access of the worker", (it) => {
  // Breaks when a tab hears of a change only where it asks, or only after the reply: the page then says that there is no
  // room beside rows that were just saved, or that all is saved beside a last save.
  it.effect(
    "is told to every tab before the reply that changed it, in both directions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const { disk, first, knew, second } = yield* begun({})
      const atFirst = yield* Queue.take(knew)
      expect(atFirst).toEqual(O.some("Writing"))
      MutableRef.set(disk.full, true)
      MutableRef.set(disk.reserve, false)
      const refused = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(reasonOf(refused)).toEqual(O.some("Full"))
      const full = yield* Queue.take(knew)
      expect(full).toEqual(O.some("Reading"))
      yield* second.ask(read)
      const still = yield* Queue.take(knew)
      expect(still).toEqual(O.some("Reading"))
      MutableRef.set(disk.full, false)
      const retried = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(Reply.guards.Saved(retried)).toBe(true)
      const room = yield* Queue.take(knew)
      expect(room).toEqual(O.some("Writing"))
    })
  )
})

it.layer(open(onDisk("Writing")))("A change of somebody who may no longer write", (it) => {
  // Breaks when the reserve is spent before the page was asked.
  it.effect(
    "does not spend the reserve",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const { access, disk, first } = yield* begun({})
      // The browser refused a write of the feed, so nothing is open.
      MutableRef.set(disk.full, true)
      MutableRef.set(disk.access, O.none())
      yield* Ref.set(access, Effect.fail(denied))
      const answer = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(reasonOf(answer)).toEqual(O.some("Refused"))
      expect(disk.steps.current).toEqual([])
      expect(disk.reserve.current).toBe(true)
    })
  )
})

it.layer(open(onDisk("Reading")))("A worker that starts on a full disk", (it) => {
  // Breaks when the feed starts, or the reserve is written, before a change of the person was saved.
  it.effect(
    "shows the last save and asks the server for nothing until a change is saved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const disk = yield* Disk
      const { discover, first, second, server } = yield* running({ feed: true })
      const access = yield* discover
      expect(access).toBe("Reading")
      const last = yield* draftIn(second)
      assertNone(last)
      yield* asksNothing(server)
      expect(disk.steps.current).toEqual([])
      MutableRef.set(disk.reserve, true)
      const source = yield* draftSource
      const staged = yield* first.ask(Command.cases.Stage.make({ source }))
      expect(Reply.guards.Saved(staged)).toBe(true)
      expect(disk.steps.current).toEqual(rescued)
      const { url } = yield* server.next
      expect(url.searchParams.get("offset")).toBe("-1")
    })
  )
})

it.layer(open(onDisk("Writing")))("The feed beside a rescue", (it) => {
  // Breaks when the feed still reads while the engine is replaced, when it does not start again, and when it starts
  // from the beginning instead of its last stored place.
  it.effect(
    "stops before the engine goes, and a later stock change reaches a comparison",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const { disk, ...tabs } = yield* begun({ feed: true })
      const { first, second, server } = tabs
      const start = yield* server.next
      const waiting = yield* copied({ request: start, tabs, cost: "12.5", position: 2 })
      yield* until({ look: first.ask(compare), wanted: isVerified })
      MutableRef.set(disk.full, true)
      const stopped = MutableRef.make<ReadonlyArray<boolean>>([])
      MutableRef.set(disk.seen, () => MutableRef.update(stopped, A.append(waiting.request.signal.aborted)))
      const answer = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(Reply.guards.Saved(answer)).toBe(true)
      expect(stopped.current).toEqual([true, true, true])
      const again = yield* server.next
      expect(again.url.searchParams.get("offset")).toBe("2_0")
      yield* copied({ request: again, tabs, cost: "13.75", position: 3 })
      const isNew = (reply: Reply) => isVerified(reply) && A.contains(costOf(reply), "13.75")
      const compared = yield* until({ look: second.ask(compare), wanted: isNew })
      expect(isNew(compared)).toBe(true)
    })
  )
})

it.layer(open(onDisk("Writing")))("The feed after a rescue that failed", (it) => {
  // Breaks when the feed starts again after a question, or takes the room the person made before their change has it.
  it.effect(
    "waits until a change is saved, and then starts by itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const { disk, ...tabs } = yield* begun({ feed: true })
      const { first, second, server } = tabs
      const start = yield* server.next
      yield* copied({ request: start, tabs, cost: "12.5", position: 2 })
      yield* until({ look: first.ask(compare), wanted: isVerified })
      MutableRef.set(disk.full, true)
      MutableRef.set(disk.reserve, false)
      const answer = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(reasonOf(answer)).toEqual(O.some("Full"))
      const kept = yield* second.ask(compare)
      expect(costOf(kept)).toHaveLength(1)
      MutableRef.set(disk.full, false)
      yield* asksNothing(server)
      const retried = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(Reply.guards.Saved(retried)).toBe(true)
      const { url } = yield* server.next
      expect(url.searchParams.get("offset")).toBe("2_0")
    })
  )
})

/** Saves an edit, and sees the feed read and the sender send. */
const savesAndGoesOn = Effect.fnUntraced(function* (
  input: Running & { readonly revision: number }
): Effect.fn.Return<void, Failure, Services> {
  const { discover, first, revision, server } = input
  const saved = yield* first.ask(typesQuantity({ revision, value: "3999" }))
  expect(Reply.guards.Saved(saved)).toBe(true)
  const access = yield* discover
  expect(access).toBe("Writing")
  const both = [yield* server.next, yield* server.next]
  expect(A.map(both, ({ request }) => request.method)).toEqual(expect.arrayContaining(["GET", "POST"]))
})

/** A shared draft whose feed and sender both have a request out, on a disk that refuses the next save. */
const refusing = Effect.fnUntraced(function* (
  because: DatabaseFailure["because"]
): Effect.fn.Return<Begun, Failure, Services | Disk> {
  const tabs = yield* begun({ feed: true, sharesAs: O.some("ana/org_prairie") })
  yield* tabs.server.next
  yield* tabs.first.ask(SharingCommand.cases.Share.make({ id: draftId }))
  yield* tabs.server.next
  MutableRef.set(tabs.disk.because, because)
  MutableRef.set(tabs.disk.full, true)
  return tabs
})

it.layer(open(onDisk("Writing")))("A refusal that does not name the storage limit", (it) => {
  // Breaks when a database opened for reading refuses every later change with the reason it was closed for.
  it.effect(
    "is tried again with the next change, also after a question opened the last save",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const tabs = yield* refusing("Refused")
      const { disk, first, second } = tabs
      const answer = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(reasonOf(answer)).toEqual(O.some("Refused"))
      const last = yield* draftIn(second)
      expect(last).toEqual(O.some({ revision: 0, choices: 0 }))
      const before = disk.steps.current
      MutableRef.set(disk.full, false)
      yield* savesAndGoesOn({ ...tabs, revision: 0 })
      expect(disk.steps.current).toEqual([...before, ...reopened])
      expect(disk.reserve.current).toBe(true)
    })
  )
})

it.layer(open(onDisk("Writing")))("A rescue whose opening fails for another reason", (it) => {
  // Breaks when the reason of the opening takes the place of the full disk and the change is no longer tried.
  it.effect(
    "is tried again with the next change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const tabs = yield* refusing("Full")
      const { disk, first, second } = tabs
      MutableRef.set(disk.reserve, false)
      MutableRef.set(disk.seen, () => MutableRef.set(disk.because, "Refused"))
      const answer = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(reasonOf(answer)).toEqual(O.some("Refused"))
      const last = yield* draftIn(second)
      expect(last).toEqual(O.some({ revision: 0, choices: 0 }))
      MutableRef.set(disk.full, false)
      yield* savesAndGoesOn({ ...tabs, revision: 0 })
    })
  )
})

it.layer(open(onDisk("Writing").pipe(Layer.merge(DraftDeliveryMemory))))("An Undo that changes nothing", (it) => {
  // Breaks when its answer starts the feed or the sender on a database that is open for reading only.
  it.effect(
    "leaves the feed and the sender alone until a change is saved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk | Device> {
      const disk = yield* Disk
      yield* stages()
      yield* shares
      yield* types({ field: "name", value: "Walnut" })
      yield* sends([])
      MutableRef.set(disk.full, true)
      MutableRef.set(disk.access, O.some("Reading"))
      const tabs = yield* running({ feed: true, sharesAs: O.some("ana/org_prairie") })
      const undone = yield* tabs.first.ask(Command.cases.Undo.make({ id: draftId, revision: 1 }))
      expect(Reply.guards.Saved(undone)).toBe(true)
      expect(undone).toMatchObject({ kept: { value: "AlreadyShared" } })
      // The feed asks the server, and both ask the page first whether they still may.
      const asked = MutableRef.make(0)
      yield* Ref.set(
        tabs.access,
        Effect.sync(() => MutableRef.increment(asked))
      )
      yield* asksNothing(tabs.server)
      expect(asked.current).toBe(0)
      expect(disk.steps.current).toEqual([])
      MutableRef.set(disk.full, false)
      yield* savesAndGoesOn({ ...tabs, revision: 1 })
    })
  )
})

it.layer(open(onDisk("Writing")))("The log of a large save", (it) => {
  // Breaks when the next opening has to repeat the file, or the copy of the inventory, in the room of the reserve.
  it.effect(
    "is shortened after a change of the person and after the feed's, and not after a question",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const { disk, ...tabs } = yield* begun({ feed: true })
      const { first, server } = tabs
      const request = yield* server.next
      yield* first.ask(read)
      expect(disk.shortened.current).toBe(1)
      yield* copied({ request, tabs, cost: "12.5", position: 2 })
      yield* until({ look: first.ask(compare), wanted: isVerified })
      // Once for the items the feed brought and once for the verified copy.
      expect(disk.shortened.current).toBe(3)
    })
  )
})

it.layer(open(onDisk("Writing")))("The sender beside a rescue", (it) => {
  // Breaks when the sender goes on with an engine that is gone, and when it does not start again after the save.
  it.effect(
    "stops while a request is out, and sends the same one again after the save",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services | Disk> {
      const { disk, first, server } = yield* begun({ sharesAs: O.some("ana/org_prairie") })
      yield* first.ask(SharingCommand.cases.Share.make({ id: draftId }))
      const out = yield* server.next
      MutableRef.set(disk.full, true)
      const stopped = MutableRef.make<ReadonlyArray<boolean>>([])
      MutableRef.set(disk.seen, () => MutableRef.update(stopped, A.append(out.request.signal.aborted)))
      const answer = yield* first.ask(typesQuantity({ revision: 0, value: "3999" }))
      expect(answer).toMatchObject({ draft: { value: { revision: 1 } } })
      expect(stopped.current).toEqual([true, true, true])
      const again = yield* server.next
      const [before, after] = yield* Effect.forEach(
        [out, again],
        ({ request }) => Effect.promise(() => request.text()),
        {
          concurrency: 1
        }
      )
      expect([again.url.href, after]).toEqual([out.url.href, before])
    })
  )
})
