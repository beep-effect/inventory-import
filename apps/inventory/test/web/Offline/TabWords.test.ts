/**
 * What one tab says while another one of the same browser chooses, saves or lets go of a file, and how long it goes on
 * saying it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { afterEach, vi } from "vitest"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import type { RefusedBecause } from "@inventory/catalog-local/Draft"
import { Command, Draft, SharingCommand, Source } from "@inventory/catalog-local/Draft"

import { copyGoneSentence } from "../../../src/web/Offline/SharedWords.rules.ts"
import { Handover } from "../../../src/web/Offline/values/Handover.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import type { SiteAnswer } from "../support/device.ts"
import { closeTabs, openDevice, openTab, readAs, turnstile, typed } from "../support/device.ts"
import { sharedImport as importId } from "../support/offlineDraft.ts"
import type { Device, Tab } from "../support/offlinePage.ts"
import { chooses, pageOf, prepared, questionOf, rest, seen, stages, takes, twoSheets } from "../support/offlinePage.ts"
import { until } from "../support/root.ts"

afterEach(() => {
  closeTabs()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const bay = new File(["sku\nSHH-9574\n"], "bay.xlsx")
const yard = new File(["sku\nSHH-9574\n"], "yard.xlsx")
const readsSent = ({ commands }: Device) => A.countBy(commands, Command.guards.Read)
const asksForSheet = Effect.fnUntraced(function* (): Effect.fn.Return<{
  readonly device: Device
  readonly first: Tab
  readonly second: Tab
}> {
  const { device, tab: first } = yield* prepared()
  MutableRef.set(device.reader, readAs(twoSheets))
  yield* chooses(first)
  const second = yield* openTab({ online: false })
  expect([pageOf(first), pageOf(second)]).toEqual(["Question", "Question"])
  return { device, first, second }
})
/** Another tab has saved a draft of this file, and no tab was told of it. */
const savesElsewhere = (input: { readonly device: Device; readonly source: Source }): Effect.Effect<void> => {
  const { device, source } = input
  MutableRef.set(device.draft, O.some(Draft.make({ source, reviewing: false, revision: 0, pending: [], redo: [] })))
  const named = { file: O.some(source.id), revision: O.some(0), sharingTold: true }
  return device.amend((row) => Prepared.make(Struct.assign(row, named)))
}

describe("two sheets of one workbook pressed in two tabs", () => {
  // Breaks when only the file of the saved draft is compared: the second tab would show rows of a sheet nobody chose
  // there, without a word. The last case breaks when the words come without a difference.
  it.live.each([
    {
      pressed: "Notes",
      says: O.some("Sheet “Notes” was not read, because sheet “Items” of “yard.xlsx” was saved first.")
    },
    { pressed: "Items", says: O.none() }
  ])(
    "opens the sheet that was saved, after $pressed was pressed",
    Effect.fnUntraced(function* ({ pressed, says }): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      const id = device.row().pipe(
        O.flatMap(({ file }) => file),
        O.getOrThrow
      )
      const { chunks, start } = yield* readAs(twoSheets)({ file: yard, sheet: O.some("Items") }).pipe(Effect.orDie)
      yield* savesElsewhere({ device, source: Source.make({ id, start, chunks }) })
      tab.runtime.readSheet(pressed)
      yield* until(() => pageOf(tab) === "Draft")
      // Where nothing is to be said, the page gets its turns to say something all the same.
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "Draft", says })
      expect(stages(device)).toBe(0)
    })
  )

  // Breaks when the sheet is looked at only before the rows are sent: the worker refuses the second save of the file.
  it.live(
    "names the sheet that lost when both were read at once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asksForSheet()
      const reader = readAs(twoSheets)
      const held = MutableRef.make(O.none<ReturnType<Device["holdRequest"]>>())
      MutableRef.set(device.reader, (asked) =>
        Effect.suspend(() => {
          MutableRef.set(held, O.some(device.holdRequest()))
          MutableRef.set(device.reader, reader)
          return reader(asked)
        })
      )
      second.runtime.readSheet("Notes")
      yield* until(() => held.pipe(MutableRef.get, O.isSome))
      const gate = held.pipe(MutableRef.get, O.getOrThrow)
      yield* gate.reached
      first.runtime.readSheet("Items")
      yield* until(() => pageOf(first) === "Draft")
      yield* gate.release
      yield* until(() => pageOf(second) === "Draft")
      const says = O.some("Sheet “Notes” was not read, because sheet “Items” of “yard.xlsx” was saved first.")
      expect(seen(second).says).toEqual(says)
    })
  )
})

describe("a workbook the person lets go after another tab saved a file", () => {
  // Breaks when the other tab's save is named as the cause: the person let the workbook go by their own press.
  it.live(
    "is said to be gone, beside the file that is open now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { source } = (yield* openDevice()).draft.pipe(MutableRef.get, O.getOrThrow)
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* takes({ tab, file: bay })
      expect(pageOf(tab)).toBe("Question")
      yield* savesElsewhere({ device, source })
      tab.runtime.leaveQuestion()
      yield* until(() => pageOf(tab) === "Draft")
      const says = "“bay.xlsx” is no longer kept here. “items_clean.csv” was saved in another tab and is open now."
      expect(seen(tab)).toMatchObject({ page: "Draft", says: O.some(says) })
    })
  )
})

describe("the note about a file that was turned away", () => {
  const turnedAway = O.some("“yard.xlsx” was not kept, because “items_clean.csv” was saved first.")

  // Breaks when the page's own Share counts as a press: a connected person would never see which file was dropped.
  it.live(
    "stays while the page shares the draft by itself, and goes with the person's next press",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { source } = (yield* openDevice()).draft.pipe(MutableRef.get, O.getOrThrow)
      const device = yield* openDevice({ empty: true })
      const tab = yield* openTab({ online: true })
      yield* savesElsewhere({ device, source })
      yield* takes({ tab, file: yard })
      yield* until(() => A.some(device.commands, SharingCommand.guards.Share))
      yield* rest
      yield* tab.opened
      expect(seen(tab)).toMatchObject({ page: "Draft", says: turnedAway })
      tab.runtime.send(typed({ draftId: source.id }))
      yield* until(() => O.isNone(seen(tab).says))
      expect(pageOf(tab)).toBe("Draft")
    })
  )

  // Breaks when the latest save read after a lost Share is announced in the note's place: the person pressed nothing.
  it.live(
    "stays when the tab with the worker closes before the page's own Share is answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { source } = (yield* openDevice()).draft.pipe(MutableRef.get, O.getOrThrow)
      const device = yield* openDevice({ empty: true })
      const second = yield* openTab({ online: true })
      const first = yield* openTab({ online: false })
      // Opened once more, the connected tab waits behind the worker of the other one. Both read by the new worker.
      const before = readsSent(device)
      second.runtime.openWorkspace("Local")
      yield* until(() => readsSent(device) === before + 2)
      yield* first.opened
      yield* second.opened
      yield* savesElsewhere({ device, source })
      const held = MutableRef.make(O.none<ReturnType<Device["holdRequest"]>>())
      MutableRef.set(device.refuses, (command) => {
        if (SharingCommand.guards.Share(command)) MutableRef.set(held, O.some(device.holdRequest()))
        return O.none()
      })
      second.runtime.chooseFile(yard)
      yield* until(() => held.pipe(MutableRef.get, O.isSome))
      yield* held.pipe(MutableRef.get, O.getOrThrow).reached
      const reads = readsSent(device)
      first.close()
      O.getOrThrow(A.last(device.workers)).announce()
      yield* until(() => readsSent(device) > reads)
      yield* rest
      yield* second.opened
      expect(seen(second)).toMatchObject({ page: "Draft", says: turnedAway })
      expect(MutableRef.get(device.shared)).toEqual(O.none())
    })
  )

  // Breaks as the one above does, where the device has no room for the Share. Breaks too when that is not said.
  it.live(
    "stays when the page's own Share is refused for lack of room",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { source } = (yield* openDevice()).draft.pipe(MutableRef.get, O.getOrThrow)
      const device = yield* openDevice({ empty: true })
      const tab = yield* openTab({ online: true })
      yield* savesElsewhere({ device, source })
      const asked = MutableRef.make(false)
      MutableRef.set(device.refuses, (command) => {
        if (!SharingCommand.guards.Share(command)) return O.none()
        MutableRef.set(asked, true)
        MutableRef.set(device.access, "Reading")
        return O.some("Full")
      })
      yield* takes({ tab, file: yard })
      yield* until(() => MutableRef.get(asked))
      yield* rest
      yield* tab.opened
      expect(seen(tab)).toMatchObject({ page: "Draft", says: turnedAway, retry: false, lastSaveOnly: true })
    })
  )

  // Breaks when the takeover drops the note, or does not see that the disk is full.
  it.live(
    "stays beside the last save when this tab takes over a device without room",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { source } = (yield* openDevice()).draft.pipe(MutableRef.get, O.getOrThrow)
      const { device, tab: first } = yield* prepared()
      const second = yield* openTab({ online: false })
      yield* savesElsewhere({ device, source })
      yield* takes({ tab: second, file: yard })
      expect(seen(second)).toMatchObject({ says: turnedAway, lastSaveOnly: false })
      MutableRef.set(device.access, "Reading")
      first.close()
      O.getOrThrow(A.last(device.workers)).announce()
      yield* until(() => seen(second).lastSaveOnly)
      expect(seen(second)).toMatchObject({ page: "Draft", says: turnedAway })
    })
  )

  // Breaks when the refusal of the other tab's file is said alone: the person would take it for their own file's.
  it.live(
    "stands before the refusal of the other tab's file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      const second = yield* openTab({ online: false })
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      const problem = FileProblem.make({
        kind: "Unreadable",
        fileName: "yard.xlsx",
        problem: "“yard.xlsx” is damaged.",
        todo: "Choose another file."
      })
      MutableRef.set(device.reader, () => Effect.fail(RefusedFile.make({ problem, sheets: O.none() })))
      second.runtime.chooseFile(bay)
      yield* until(() => O.isSome(seen(second).says))
      yield* second.opened
      const says =
        "“bay.xlsx” was not kept, because another tab had already chosen a file. “yard.xlsx” is damaged. Choose another file."
      expect(seen(second)).toMatchObject({ page: "File choice", says: O.some(says) })
    })
  )
})

describe("what the page says when it checks the access by itself", () => {
  const turnedAway = O.some("“yard.xlsx” was not kept, because “items_clean.csv” was saved first.")
  const checksSent = ({ asked }: Device) => A.countBy(asked, ({ path }) => path === "/api/auth/offline-import")
  const noted = Effect.fnUntraced(function* (): Effect.fn.Return<{ readonly device: Device; readonly tab: Tab }> {
    const { source } = (yield* openDevice()).draft.pipe(MutableRef.get, O.getOrThrow)
    const { device, tab } = yield* prepared()
    yield* savesElsewhere({ device, source })
    yield* takes({ tab, file: yard })
    expect(seen(tab)).toMatchObject({ page: "Draft", says: turnedAway })
    return { device, tab }
  })

  // Breaks when the read after the check is given none of the words: a person who was away would never see them.
  it.live(
    "stays when the network comes back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* noted()
      const before = checksSent(device)
      tab.reconnect()
      yield* until(() => checksSent(device) > before)
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "Draft", says: turnedAway })
      tab.runtime.openWorkspace("Local")
      yield* tab.opened
      // Breaks when a person's own press keeps them too.
      expect(seen(tab)).toMatchObject({ page: "Draft", says: O.none() })
    })
  )

  // Breaks when the words are carried without a look at the file they stood beside.
  it.live(
    "goes when another draft is open after the check",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* noted()
      const { chunks, start } = yield* readAs([])({ file: bay, sheet: O.none() }).pipe(Effect.orDie)
      const id = UploadKey.make(SecureRandom.uuidV4Unsafe())
      yield* savesElsewhere({ device, source: Source.make({ id, start, chunks }) })
      tab.reconnect()
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "Draft", says: O.none() })
    })
  )

  // Breaks when the page goes on asking for a file that the check has just found this browser, or this person, may not
  // give it.
  it.live.each<{ readonly found: string; readonly answer: SiteAnswer }>([
    { found: "the site takes no new file", answer: { kind: "Granted", role: "editor", noNewFiles: true } },
    { found: "the person may only read", answer: { kind: "Granted", role: "viewer" } }
  ])(
    "goes with the file choice it speaks of, where $found",
    Effect.fnUntraced(function* ({ answer }): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.keepsFiles, false)
      yield* chooses(tab)
      const says = O.some('"yard.xlsx" was not kept on this device. Free some space, then choose the file again.')
      tab.reconnect()
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "File choice", says })
      MutableRef.set(device.site, answer)
      tab.reconnect()
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "File choice", says: O.none() })
    })
  )

  // Breaks when the picker's own refusal is not told as one about a file.
  it.live(
    "stays where the picker refused a file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { tab } = yield* prepared()
      tab.runtime.sayOfFile("“plan.pdf” is not a spreadsheet.")
      tab.reconnect()
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "File choice", says: O.some("“plan.pdf” is not a spreadsheet.") })
    })
  )

  // Breaks when every message outlives the check: the page would say that saving stopped while it saves again.
  it.live(
    "is not that saving stopped, once another worker saves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      const isTyped = MutableRef.make(true)
      tab.runtime.typeInCell({ row: RowId.make("row-2"), holds: () => MutableRef.get(isTyped) })
      A.forEach(device.workers, (worker) => worker.fail())
      yield* until(() => O.exists(seen(tab).says, Str.startsWith("Saving stopped on this device.")))
      MutableRef.set(isTyped, false)
      tab.reconnect()
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "Draft", says: O.none() })
    })
  )

  // Breaks as the one above does: the page would say that the draft is shared and that it was not saved.
  it.live(
    "is not that the page's own Share was not saved, once there is room again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const isFull = MutableRef.make(false)
      MutableRef.set(device.refuses, (command) => {
        if (SharingCommand.guards.Share(command)) MutableRef.set(isFull, true)
        return O.liftPredicate<RefusedBecause>("Full", () => MutableRef.get(isFull))
      })
      const tab = yield* openTab({ online: true })
      yield* until(() => O.exists(seen(tab).says, Str.startsWith("Not saved.")))
      MutableRef.set(device.refuses, () => O.none())
      tab.reconnect()
      yield* until(() => A.some(device.commands, SharingCommand.guards.Share))
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "Draft", says: O.none(), retry: false })
    })
  )

  // Breaks when a page that works without a draft hands on its progress: "Reading rows…" would stay on the screen.
  it.live(
    "is not the progress of a file that was being read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      const held = MutableRef.make(false)
      MutableRef.set(device.reader, ({ onProgress }) =>
        Effect.suspend(() => {
          onProgress?.({ rowsRead: 40 })
          MutableRef.set(held, true)
          return Effect.never
        })
      )
      tab.runtime.readSheet("Items")
      yield* until(() => MutableRef.get(held))
      expect(seen(tab).says).toEqual(O.some("Reading rows on this device · 40"))
      MutableRef.set(device.reader, readAs(twoSheets))
      tab.reconnect()
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "Question", says: O.none() })
    })
  )
})

describe("a draft another tab changed", () => {
  // Breaks when the tab does not read again as its worker takes over: it would press on a revision that is long gone.
  it.live(
    "is read again by the tab whose worker takes over",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const first = yield* openTab({ online: false })
      const second = yield* openTab({ online: false })
      const revisionOn = ({ runtime }: Tab) =>
        runtime.View.$match(runtime.localRegistry.get(runtime.view), {
          Opening: () => O.none<number>(),
          Locked: () => O.none<number>(),
          Workspace: ({ draft }) => O.map(draft, ({ revision }) => revision)
        })
      // No tab was told of it.
      MutableRef.update(
        device.draft,
        O.map((draft) => Draft.make(Struct.assign(draft, { revision: 1 })))
      )
      yield* rest
      expect(revisionOn(second)).toEqual(O.some(0))
      first.close()
      O.getOrThrow(A.last(device.workers)).announce()
      yield* until(() => O.contains(revisionOn(second), 1))
      expect(readsSent(device)).toBe(3)
    })
  )

  // Breaks when the text the browser hands over is taken for the record: it may be older than what the page has read.
  it.live(
    "goes on being promised when the browser tells late of an older record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const change = (told: boolean) => device.amend((row) => Prepared.make(Struct.assign(row, { sharingTold: told })))
      yield* change(false)
      const older = device.index()
      yield* change(true)
      const tab = yield* openTab({ online: false })
      const { localRegistry, sharingTold } = tab.runtime
      tab.hearLate(older)
      yield* rest
      expect(localRegistry.get(sharingTold)).toBe(true)
    })
  )
})

describe("a cleared draft that is acknowledged while another tab opens", () => {
  // Breaks when the record's import counts as a copy that was here: the tab would say that the import was confirmed.
  it.live.each([{ removed: false }, { removed: true }])(
    "is nothing to speak of there: removed $removed",
    Effect.fnUntraced(function* ({ removed }): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const handover = O.some(Handover.make({ importId, opening: 0, omitted: 0, resultRead: false, removed }))
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { handover })))
      MutableRef.set(device.draft, O.none())
      const first = yield* openTab({ online: false })
      // A tab reads as it opens and once more as its worker takes over. After both the first one asks for nothing by
      // itself, so the next request is the opening tab's.
      yield* until(() => readsSent(device) === 2)
      yield* first.opened
      const reading = device.holdRequest()
      const opening = yield* Effect.forkChild(openTab({ online: false }))
      yield* reading.reached
      first.runtime.leaveQuestion()
      yield* until(() => O.exists(device.row(), ({ file }) => O.isNone(file)))
      yield* until(() => pageOf(first) === "File choice")
      yield* reading.release
      const second = yield* Fiber.join(opening)
      yield* rest
      yield* second.opened
      expect(seen(second)).toMatchObject({ page: "File choice", says: O.none() })
    })
  )
})

describe("a workbook another tab let go", () => {
  // Breaks when the words go with the file choice, or when only the first of two checks keeps them. They ask for nothing,
  // so no change of rights makes them untrue, and nothing else tells the person where the workbook went.
  it.live(
    "is still named once a check finds other rights",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asksForSheet()
      first.runtime.leaveQuestion()
      yield* rest
      yield* first.opened
      second.hearIndex()
      yield* until(() => pageOf(second) === "File choice")
      const says = O.some("“yard.xlsx” was not kept: another tab let it go.")
      expect(seen(second)).toMatchObject({ says })
      MutableRef.set(device.site, { kind: "Granted", role: "viewer", noNewFiles: true })
      second.reconnect()
      yield* second.opened
      yield* rest
      expect(seen(second)).toMatchObject({ page: "File choice", says })
      second.reconnect()
      yield* second.opened
      yield* rest
      expect(seen(second)).toMatchObject({ page: "File choice", says })
    })
  )
})

describe("a file another tab let go while this one read it", () => {
  // Breaks when only a tab that asked about a sheet remembers its words: this one asked nothing, and would drop them.
  it.live(
    "is still named once a check finds other rights",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab: second } = yield* prepared()
      const reading = turnstile()
      const reader = readAs([])
      MutableRef.set(device.reader, (asked) => reader(asked).pipe(Effect.tap(reading.pass)))
      const gate = reading.hold()
      second.runtime.chooseFile(yard)
      yield* gate.reached
      MutableRef.set(device.reader, readAs(twoSheets))
      const first = yield* openTab({ online: false })
      expect(pageOf(first)).toBe("Question")
      first.runtime.leaveQuestion()
      yield* rest
      yield* first.opened
      yield* gate.release
      yield* second.opened
      const says = O.some("“yard.xlsx” was not kept: another tab let it go.")
      yield* until(() => O.isSome(seen(second).says) && pageOf(second) === "File choice")
      expect(seen(second)).toMatchObject({ page: "File choice", says })
      MutableRef.set(device.site, { kind: "Granted", role: "viewer", noNewFiles: true })
      second.reconnect()
      yield* second.opened
      yield* rest
      expect(seen(second)).toMatchObject({ page: "File choice", says })
    })
  )
})

describe("a confirmed copy that went while its letting go was interrupted", () => {
  // Breaks when the opening tab does not know that a copy was here: the file would be gone without a word.
  it.live(
    "is spoken of by the tab that opens next",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const handover = O.some(Handover.make({ importId, opening: 0, omitted: 0, resultRead: true, removed: false }))
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { handover, leaving: true })))
      MutableRef.set(device.draft, O.none())
      const tab = yield* openTab({ online: false })
      yield* until(() => pageOf(tab) === "File choice")
      expect(seen(tab)).toMatchObject({ says: O.some(copyGoneSentence({ noNewFiles: false })) })
    })
  )

  // Breaks when the words go with the file choice they name, or when only the first of two checks keeps them. The person
  // was away, and nothing else tells them where the file went.
  it.live(
    "is still spoken of, with the way on that is left, once a check finds other rights",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const handover = O.some(Handover.make({ importId, opening: 0, omitted: 0, resultRead: true, removed: false }))
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { handover, leaving: true })))
      MutableRef.set(device.draft, O.none())
      const tab = yield* openTab({ online: true })
      yield* until(() => pageOf(tab) === "File choice")
      yield* tab.opened
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { handover: O.none(), leaving: false })))
      MutableRef.set(device.site, { kind: "Granted", role: "viewer", noNewFiles: true })
      const says = O.some(copyGoneSentence({ noNewFiles: true }))
      tab.reconnect()
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "File choice", says })
      tab.reconnect()
      yield* tab.opened
      yield* rest
      expect(seen(tab)).toMatchObject({ page: "File choice", says })
    })
  )
})

describe("where the keyboard goes after a pressed sheet", () => {
  const focus = ({ runtime }: Tab) => ({
    answered: runtime.localRegistry.get(runtime.sheetsAnswered),
    toFileChoice: runtime.localRegistry.get(runtime.questionLeft)
  })
  const refuses = (input: { readonly device: Device; readonly sheets: RefusedFile["sheets"] }) => {
    const problem = FileProblem.make({
      kind: "Unreadable",
      fileName: "yard.xlsx",
      problem: "The sheet is damaged.",
      todo: "Choose another file."
    })
    MutableRef.set(input.device.reader, () => Effect.fail(RefusedFile.make({ problem, sheets: input.sheets })))
  }

  // Breaks when the question is the same to the page: the pressed button is gone, and the focus would be on nothing.
  it.live(
    "is the question again each time a sheet is refused, and not when the page reads by itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asksForSheet()
      const sheets = O.flatMap(questionOf(first), (asks) => ("sheets" in asks ? O.some(asks.sheets) : O.none()))
      refuses({ device, sheets })
      first.runtime.readSheet("Items")
      yield* until(() => focus(first).answered === 1)
      yield* first.opened
      first.runtime.readSheet("Items")
      yield* until(() => focus(first).answered === 2)
      expect([pageOf(first), focus(first)]).toEqual(["Question", { answered: 2, toFileChoice: false }])
      yield* rest
      expect(focus(second)).toEqual({ answered: 0, toFileChoice: false })
    })
  )

  // Breaks when a workbook without another sheet leaves the focus on a question that is gone.
  it.live(
    "is the file choice where no sheet is left, once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first } = yield* asksForSheet()
      refuses({ device, sheets: O.none() })
      first.runtime.readSheet("Items")
      yield* until(() => pageOf(first) === "File choice")
      expect([pageOf(first), focus(first)]).toEqual(["File choice", { answered: 0, toFileChoice: true }])
      first.runtime.focusArrived()
      expect(focus(first).toFileChoice).toBe(false)
    })
  )

  // Breaks when the wish outlives the file that ended it: a file choice drawn much later would take the focus.
  it.live(
    "is no longer the file choice once a file is shown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, first, second } = yield* asksForSheet()
      first.runtime.leaveQuestion()
      yield* until(() => pageOf(first) === "File choice")
      expect(focus(first).toFileChoice).toBe(true)
      MutableRef.set(device.reader, readAs([]))
      second.hearIndex()
      yield* until(() => pageOf(second) === "File choice")
      yield* takes({ tab: second, file: bay })
      first.hearIndex()
      yield* until(() => pageOf(first) === "Draft")
      expect(focus(first).toFileChoice).toBe(false)
    })
  )
})
