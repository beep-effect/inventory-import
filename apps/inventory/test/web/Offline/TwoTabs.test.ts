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

import { Command, Draft, Source } from "@inventory/catalog-local/Draft"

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
  return { goesOn: gate.release.pipe(Effect.andThen(until(() => pageOf(tab) !== "Question"))) }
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
      yield* goesOn
      yield* until(() => pageOf(first) === "Draft")
      expect([pageOf(second), seen(first).says]).toEqual(["Draft", bayGaveWay])
      expect(stored(device)).toEqual({ ...whole, files: 0 })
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

describe("a sheet question that is out of date", () => {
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
