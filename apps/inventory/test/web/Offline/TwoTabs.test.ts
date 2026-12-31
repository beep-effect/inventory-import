/**
 * Two tabs of one browser that read, save and let go of files at the same time.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { afterEach, vi } from "vitest"

import { SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { Command, Draft, SharingCommand, Source } from "@inventory/catalog-local/Draft"

import { sharingSentence } from "../../../src/web/Offline/SharedWords.rules.ts"
import { Handover } from "../../../src/web/Offline/values/Handover.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import { closeTabs, openDevice, openTab, readAs, turnstile } from "../support/device.ts"
import { sharedImport as importId } from "../support/offlineDraft.ts"
import type { Device, Tab } from "../support/offlinePage.ts"
import {
  chooses,
  empty,
  pageOf,
  prepared,
  questionOf,
  rest,
  seen,
  stages,
  stored,
  takes,
  twoSheets,
  whole
} from "../support/offlinePage.ts"
import { until } from "../support/root.ts"

afterEach(() => {
  closeTabs()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const bay = new File(["sku\nSHH-9574\n"], "bay.xlsx")
const bayGaveWay = O.some("“bay.xlsx” was not kept, because “yard.xlsx” was saved first.")
/** What the record says of the promise beside the file choice, and of which file. */
const promise = (device: Device) =>
  O.map(device.row(), ({ fileName, promiseLost, sharingTold }) => ({
    fileName,
    promiseLost,
    sharingTold
  }))
/** What a tab says of sharing the draft on screen. */
const promised = ({ runtime }: Tab) => {
  const { localRegistry, promiseLost, sharingTold } = runtime
  const told = localRegistry.get(sharingTold)
  const isLost = localRegistry.get(promiseLost)
  const state = SharingState.cases.Private.make({})
  const words = sharingSentence({ offered: true, paused: false, promiseLost: isLost, sending: false, state, told })
  return { promiseLost: isLost, sharingTold: told, words }
}
const willBeShared = {
  promiseLost: false,
  sharingTold: true,
  words:
    "On this device for now. It will be shared with colleagues who can see imports. Nothing is sent until you are online and your access is confirmed."
}
/** Both tabs rest, and the browser has told the first of them what the other wrote. */
const bothHeard = Effect.fnUntraced(function* ({ first, second }: Both): Effect.fn.Return<void> {
  yield* rest
  yield* first.opened
  yield* second.opened
  first.hearIndex()
  yield* rest
  yield* first.opened
})
const readsSent = ({ commands }: Device) => A.countBy(commands, Command.guards.Read)

interface Both {
  readonly device: Device
  readonly first: Tab
  readonly second: Tab
}

/** Both tabs ask which sheet of `yard.xlsx` to read. */
const asking = Effect.fnUntraced(function* (): Effect.fn.Return<Both> {
  const { device, tab: first } = yield* prepared()
  MutableRef.set(device.reader, readAs(twoSheets))
  yield* chooses(first)
  const second = yield* openTab({ online: false })
  expect([pageOf(first), pageOf(second)]).toEqual(["Question", "Question"])
  return { device, first, second }
})

/** The first tab lets the asked workbook go. */
const leaves = Effect.fnUntraced(function* ({ runtime, opened }: Tab): Effect.fn.Return<void> {
  runtime.leaveQuestion()
  yield* rest
  yield* opened
})

/** A tab reads the workbook and stops just before its first save arrives. */
const savesSlowly = Effect.fnUntraced(function* (input: {
  readonly device: Device
  readonly tab: Tab
}): Effect.fn.Return<{
  /** Lets the save arrive, and does not wait for what comes of it. */
  readonly lets: Effect.Effect<void>
  readonly goesOn: Effect.Effect<void>
}> {
  const { device, tab } = input
  const reader = readAs(twoSheets)
  const held = MutableRef.make(O.none<ReturnType<Device["holdRequest"]>>())
  MutableRef.set(device.reader, (asked) =>
    Effect.suspend(() => {
      MutableRef.set(held, O.some(device.holdRequest()))
      MutableRef.set(device.reader, reader)
      return reader(asked)
    })
  )
  tab.runtime.readSheet("Items")
  yield* until(() => held.pipe(MutableRef.get, O.isSome))
  const gate = held.pipe(MutableRef.get, O.getOrThrow)
  yield* gate.reached
  return {
    lets: Effect.asVoid(gate.release),
    goesOn: gate.release.pipe(Effect.andThen(until(() => pageOf(tab) !== "Question")))
  }
})

describe("a workbook that one tab saves while the other chooses another file", () => {
  // Breaks when the record that names the other file wins: every later opening would refuse the saved work.
  it.live(
    "opens in both, and the tab whose file is let go says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asking()
      const { goesOn } = yield* savesSlowly({ device, tab: second })
      yield* leaves(first)
      yield* takes({ tab: first, file: bay })
      expect(stored(device)).toMatchObject({ files: 1 })
      const dropped = O.flatMap(device.row(), ({ file }) => file)
      yield* goesOn
      yield* until(() => pageOf(first) === "Draft")
      // Either tab may put the record right. The first says the same whichever it was, for the record keeps the cause.
      expect([pageOf(second), seen(first).says]).toEqual(["Draft", bayGaveWay])
      expect(O.flatMap(device.row(), ({ gaveWay }) => gaveWay)).toEqual(dropped)
      expect(stored(device)).toEqual({ ...whole, files: 0 })
      yield* bothHeard({ device, first, second })
      expect([promised(first), promised(second)]).toEqual([willBeShared, willBeShared])
      expect(seen(first).says).toEqual(bayGaveWay)
      const again = yield* openTab({ online: false })
      expect(pageOf(again)).toBe("Draft")
    })
  )

  // Breaks when only the other tab repairs the record, or the promise beside its file is carried over to this one.
  it.live(
    "opens and names the other file when its tab was closed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asking()
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { sharingTold: false })))
      const { goesOn } = yield* savesSlowly({ device, tab: first })
      yield* leaves(second)
      yield* takes({ tab: second, file: bay })
      expect(promise(device)).toMatchObject(O.some({ fileName: O.some("bay.xlsx"), sharingTold: true }))
      second.close()
      yield* goesOn
      expect(seen(first)).toMatchObject({ page: "Draft", says: bayGaveWay })
      expect(stored(device)).toEqual({ ...whole, files: 0 })
      expect(promise(device)).toEqual(O.some({ fileName: O.some("yard.xlsx"), sharingTold: false, promiseLost: false }))
    })
  )

  // Breaks when the page takes a record that names nothing for its own: the draft would be called lost, or never shared.
  // Breaks too when a tab keeps what it first read of the promise: it would say that the file stays on this device.
  it.live(
    "opens and is named again when the other tab only let it go",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asking()
      const { goesOn } = yield* savesSlowly({ device, tab: second })
      yield* leaves(first)
      expect(stored(device)).toEqual(empty)
      yield* goesOn
      expect(seen(second)).toMatchObject({ page: "Draft", says: O.none() })
      expect(stored(device)).toEqual({ ...whole, files: 0 })
      expect(promise(device)).toEqual(O.some({ fileName: O.some("yard.xlsx"), sharingTold: true, promiseLost: false }))
      yield* until(() => pageOf(first) === "Draft")
      yield* bothHeard({ device, first, second })
      expect([promised(first), promised(second)]).toEqual([willBeShared, willBeShared])
    })
  )

  // Breaks when a tab takes the draft in the database for its own: the record would go on naming the refused file.
  it.live(
    "is the only draft when both save a workbook at once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asking()
      const yard = yield* savesSlowly({ device, tab: first })
      yield* leaves(second)
      yield* takes({ tab: second, file: bay })
      const bayToo = yield* savesSlowly({ device, tab: second })
      const answered = device.holdReply()
      yield* yard.lets
      yield* answered.reached
      // The worker is still at the first save, so the second waits in its queue.
      yield* bayToo.lets
      yield* rest
      // The first tab stops before it puts the record right, so the record still names the refused file.
      // The second still waits for its refusal then, so the request held here can only be the first tab's.
      const refused = device.holdReply()
      const repairs = device.holdRequest()
      yield* answered.release
      yield* repairs.reached
      yield* refused.reached
      yield* refused.release
      yield* until(() => pageOf(second) === "Draft")
      expect(seen(second).says).toEqual(bayGaveWay)
      expect(promise(device)).toMatchObject(O.some({ fileName: O.some("yard.xlsx") }))
      expect(stored(device)).toEqual({ ...whole, files: 0 })
      yield* repairs.release
      yield* until(() => pageOf(first) === "Draft")
      expect(stages(device)).toBe(2)
      expect(stored(device)).toEqual({ ...whole, files: 0 })
      const draft = device.draft.pipe(MutableRef.get, O.getOrThrow)
      expect(draft.source.start.head.fileName).toBe("yard.xlsx")
    })
  )

  // Breaks when the record is not looked at before the first save: the file the person chose last would be let go.
  it.live(
    "gives way to it as long as nothing was saved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asking()
      const reading = turnstile()
      const reader = readAs(twoSheets)
      MutableRef.set(device.reader, (asked) => reader(asked).pipe(Effect.tap(reading.pass)))
      const gate = reading.hold()
      second.runtime.readSheet("Items")
      yield* gate.reached
      yield* leaves(first)
      yield* takes({ tab: first, file: bay })
      yield* gate.release
      yield* second.opened
      const says = O.some("“yard.xlsx” was not kept: another tab let it go.")
      expect(seen(second)).toMatchObject({ page: "Question", says })
      expect(questionOf(second)).toMatchObject(O.some({ fileName: "bay.xlsx" }))
      expect([stages(device), MutableHashMap.size(device.files)]).toEqual([0, 1])
    })
  )
})

describe("a saved draft beside a record that names an unread file", () => {
  // Breaks when the two are called a contradiction, or the promise beside the unread file is carried to the draft.
  it.live(
    "opens, lets the unread file go and promises nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const saved = yield* openDevice()
      const draft = MutableRef.get(saved.draft)
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* takes({ tab, file: bay })
      expect(promise(device)).toMatchObject(O.some({ fileName: O.some("bay.xlsx"), sharingTold: true }))
      tab.close()
      MutableRef.set(device.draft, draft)
      const again = yield* openTab({ online: false })
      const says = O.some("“bay.xlsx” was not kept, because “items_clean.csv” was saved first.")
      expect(seen(again)).toMatchObject({ page: "Draft", says })
      expect(stored(device)).toEqual({ ...whole, files: 0 })
      const none = { fileName: O.some("items_clean.csv"), sharingTold: false, promiseLost: true }
      expect(promise(device)).toEqual(O.some(none))
      const { localRegistry, promiseLost, sharingTold } = again.runtime
      expect([localRegistry.get(promiseLost), localRegistry.get(sharingTold)]).toEqual([true, false])
    })
  )
})

describe("a promise that another tab still knew", () => {
  // Breaks when only the words change: the page would promise to share a file, and wait for its next visit to do it.
  it.live(
    "is kept by a connected tab that hears of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { sharingTold: false, promiseLost: true })))
      const tab = yield* openTab({ online: true })
      const shares = () => A.countBy(device.commands, SharingCommand.guards.Share)
      yield* rest
      expect([promised(tab).sharingTold, shares()]).toEqual([false, 0])
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { sharingTold: true, promiseLost: false })))
      tab.hearIndex()
      yield* until(() => shares() === 1)
      expect(promised(tab).sharingTold).toBe(true)
    })
  )
})

describe("a file chosen where another tab was first", () => {
  // Breaks when the page locks: the person would read of a change in another tab, and never which file was dropped.
  it.live(
    "is named beside the workbook the other tab chose",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      const second = yield* openTab({ online: false })
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      yield* takes({ tab: second, file: bay })
      const says = O.some("“bay.xlsx” was not kept, because another tab had already chosen a file.")
      expect(seen(second)).toMatchObject({ page: "Question", says })
      expect(questionOf(second)).toMatchObject(O.some({ fileName: "yard.xlsx" }))
      expect(stored(device)).toEqual({ ...empty, named: true, files: 1 })
    })
  )

  // Breaks when only an unread file is looked for, and not a saved draft.
  it.live(
    "is named beside the draft the other tab saved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const saved = yield* openDevice()
      const other = saved.draft.pipe(MutableRef.get, O.getOrThrow)
      const { device, tab } = yield* prepared()
      // The other tab has saved it, and this one was not told yet.
      const { id } = other.source
      MutableRef.set(device.draft, O.some(other))
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { file: O.some(id), revision: O.some(0) })))
      yield* takes({ tab, file: bay })
      const says = O.some("“bay.xlsx” was not kept, because “items_clean.csv” was saved first.")
      expect(seen(tab)).toMatchObject({ page: "Draft", says })
      expect(MutableHashMap.size(device.files)).toBe(0)
    })
  )
})

const bayMadeRoom = O.some("“bay.xlsx” was not kept, because “items_clean.csv” was saved first.")
/** Another tab saved its draft while the record named an unread file, and put the record right as the page does. */
const putsRight = Effect.fnUntraced(function* (input: {
  readonly device: Device
  readonly saved: Draft
}): Effect.fn.Return<void> {
  const { device, saved } = input
  MutableRef.set(device.draft, O.some(saved))
  yield* device.amend((row) =>
    Prepared.make(Struct.assign(row, { file: O.some(saved.source.id), gaveWay: row.file, revision: O.some(0) }))
  )
})

describe("a sheet question that is out of date", () => {
  // Breaks when only a draft or a cleared one is noticed: a press on the old question would end in silence.
  it.live(
    "ends, and names the workbook, once another tab let it go",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { first, second } = yield* asking()
      yield* leaves(first)
      expect(seen(first)).toMatchObject({ page: "File choice", says: O.none() })
      second.hearIndex()
      yield* until(() => pageOf(second) === "File choice")
      expect(seen(second).says).toEqual(O.some("“yard.xlsx” was not kept: another tab let it go."))
    })
  )

  // Breaks when a word heard during the read asks for another one: that finds nothing gone, and wipes the note.
  it.live(
    "goes on naming the workbook when the other tab is heard during the read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asking()
      yield* leaves(first)
      const reads = readsSent(device)
      const reading = device.holdRequest()
      second.hearIndex()
      yield* reading.reached
      second.hearIndex()
      second.hearIndex()
      yield* reading.release
      yield* until(() => pageOf(second) === "File choice")
      yield* rest
      yield* second.opened
      expect(seen(second).says).toEqual(O.some("“yard.xlsx” was not kept: another tab let it go."))
      expect(readsSent(device)).toBe(reads + 1)
    })
  )

  // Breaks as the one above does, where the read finds the draft of the other tab.
  it.live(
    "goes on naming the workbook a saved draft took the place of",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const saved = yield* openDevice()
      const other = saved.draft.pipe(MutableRef.get, O.getOrThrow)
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* takes({ tab, file: bay })
      expect(pageOf(tab)).toBe("Question")
      const { id } = other.source
      MutableRef.set(device.draft, O.some(other))
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { file: O.some(id), revision: O.some(0) })))
      const reading = device.holdRequest()
      tab.hearIndex()
      yield* reading.reached
      tab.hearIndex()
      yield* reading.release
      yield* until(() => pageOf(tab) === "Draft")
      yield* rest
      yield* tab.opened
      const says = "“bay.xlsx” is no longer kept here. “items_clean.csv” was saved in another tab and is open now."
      expect(seen(tab).says).toEqual(O.some(says))
    })
  )

  // Breaks when only the tab that puts the record right names the cause: which one does is chance.
  it.live(
    "names the draft that was saved first when another tab has put the record right",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const saved = (yield* openDevice()).draft.pipe(MutableRef.get, O.getOrThrow)
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* takes({ tab, file: bay })
      expect(pageOf(tab)).toBe("Question")
      yield* putsRight({ device, saved })
      tab.hearIndex()
      yield* until(() => pageOf(tab) === "Draft")
      expect(seen(tab).says).toEqual(bayMadeRoom)
    })
  )

  // Breaks as the one above does, where the workbook was still being read.
  it.live(
    "names the draft that was saved first when its own reading ends after that",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const saved = (yield* openDevice()).draft.pipe(MutableRef.get, O.getOrThrow)
      const { device, tab } = yield* prepared()
      const reading = turnstile()
      const reader = readAs(twoSheets)
      MutableRef.set(device.reader, (asked) => reader(asked).pipe(Effect.tap(reading.pass)))
      yield* takes({ tab, file: bay })
      const gate = reading.hold()
      tab.runtime.readSheet("Items")
      yield* gate.reached
      yield* putsRight({ device, saved })
      yield* gate.release
      yield* until(() => pageOf(tab) === "Draft")
      expect(seen(tab).says).toEqual(bayMadeRoom)
    })
  )

  // Breaks when only the browser's word ends the question: a press can come before it.
  it.live(
    "names the workbook when a sheet is pressed first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asking()
      yield* leaves(first)
      second.runtime.readSheet("Items")
      yield* rest
      yield* second.opened
      const says = O.some("“yard.xlsx” was not kept: another tab let it go.")
      expect(seen(second)).toMatchObject({ page: "File choice", says })
      expect(stages(device)).toBe(0)
    })
  )

  // Breaks when the pressed name is read from another workbook that has a sheet of the same name.
  it.live(
    "answers nothing about the workbook another tab chose",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asking()
      yield* leaves(second)
      yield* takes({ tab: second, file: bay })
      first.runtime.readSheet("Items")
      yield* rest
      yield* first.opened
      expect(questionOf(first)).toMatchObject(O.some({ fileName: "bay.xlsx" }))
      expect(stages(device)).toBe(0)
    })
  )

  // Breaks when a workbook that another tab has read locks the page of a person who wants another file.
  it.live(
    "opens the draft another tab made of it, instead of letting it go",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const saved = yield* openDevice()
      const other = saved.draft.pipe(MutableRef.get, O.getOrThrow)
      const { device, first } = yield* asking()
      // The other tab has saved it, and this one was not told yet.
      const id = device.row().pipe(
        O.flatMap(({ file }) => file),
        O.getOrThrow
      )
      const source = Source.make(Struct.assign(other.source, { id }))
      MutableRef.set(device.draft, O.some(Draft.make(Struct.assign(other, { source }))))
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { revision: O.some(0) })))
      yield* leaves(first)
      expect([pageOf(first), stored(device)]).toEqual(["Draft", whole])
    })
  )
})

describe("a cleared draft in two tabs", () => {
  /** Both tabs say that the browser cleared the draft, whose import was removed online. */
  const cleared = Effect.fnUntraced(function* (): Effect.fn.Return<Both> {
    const device = yield* openDevice()
    const handover = O.some(Handover.make({ importId, opening: 0, omitted: 0, resultRead: false, removed: true }))
    yield* device.amend((row) => Prepared.make(Struct.assign(row, { handover })))
    MutableRef.set(device.draft, O.none())
    const first = yield* openTab({ online: false })
    const second = yield* openTab({ online: false })
    return { device, first, second }
  })

  // Breaks when a tab reads again for the revision of the draft it already calls cleared: both would never rest.
  it.live(
    "wakes neither tab, so that the person can acknowledge it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* cleared()
      const before = readsSent(device)
      first.hearIndex()
      second.hearIndex()
      yield* rest
      expect([readsSent(device), pageOf(first), pageOf(second)]).toEqual([before, "Question", "Question"])
    })
  )

  // Breaks when the other tab keeps the question, or what it knew of the old import: the next draft would be called
  // removed online.
  it.live(
    "is forgotten by both once one of them was told, with its import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* cleared()
      const isRemoved = ({ runtime }: Tab) => runtime.localRegistry.get(runtime.removedOnline)
      expect([questionOf(second), isRemoved(second)]).toMatchObject([
        O.some({ importId: O.none(), removed: true }),
        true
      ])
      yield* leaves(first)
      second.hearIndex()
      yield* until(() => pageOf(second) === "File choice")
      expect([seen(second).says, isRemoved(second)]).toEqual([O.none(), false])
      yield* chooses(first)
      second.hearIndex()
      yield* until(() => pageOf(second) === "Draft")
      expect([seen(second).says, isRemoved(first), isRemoved(second)]).toEqual([O.none(), false, false])
      expect(stored(device)).toEqual(whole)
    })
  )

  // Breaks when only an emptied record or a saved draft is noticed: the tab that slept through the first would hold the
  // old question as long as the next workbook waits for its sheet.
  it.live(
    "is forgotten by a tab that hears only of the next workbook",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* cleared()
      yield* leaves(first)
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* takes({ tab: first, file: bay })
      second.hearIndex()
      yield* until(() => O.exists(questionOf(second), ({ fileName }) => fileName === "bay.xlsx"))
      expect(second.runtime.localRegistry.get(second.runtime.removedOnline)).toBe(false)
    })
  )
})

describe("a reply of the worker", () => {
  // Breaks when each listener of a tab reads the reply for itself: with a long file that is seconds of a frozen page.
  it.live(
    "is read once by the tab that waits for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      // Each tab loads its modules afresh, so this is the schema of the tab opened last.
      const { Reply } = yield* Effect.promise(() => import("@inventory/catalog-local/Draft"))
      const read = vi.spyOn(Reply, "decodeUnknownOption")
      const before = A.length(device.commands)
      yield* chooses(tab)
      const replies = A.length(device.commands) - before
      const saved = A.countBy(read.mock.results, ({ value }) => O.exists(value, Reply.guards.Saved))
      read.mockRestore()
      expect(replies).toBeGreaterThan(0)
      expect(saved).toBe(replies)
    })
  )
})
