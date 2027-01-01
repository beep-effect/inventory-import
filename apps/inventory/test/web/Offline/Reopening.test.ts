/**
 * What the offline page does with the work a browser kept, after a stop halfway, a full disk or a cleared browser, and
 * the question a workbook asks before any of its sheets is a draft.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import { afterEach, vi } from "vitest"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { maxFileBytes } from "@inventory/catalog-domain/Reading/Spreadsheet.rules"
import { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import type { RefusedBecause, UnopenedBecause } from "@inventory/catalog-local/Draft"
import { Command, Draft } from "@inventory/catalog-local/Draft"

import { Question } from "../../../src/web/Offline/Recovery.rules.ts"
import type { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { closeTabs, openDevice, openTab, readAs, typed } from "../support/device.ts"
import { buttons } from "../support/markup.ts"
import type { Device, Tab } from "../support/offlinePage.ts"
import {
  chooses,
  chosenFile,
  drawnBy,
  empty,
  isStage,
  pageOf,
  prepared,
  questionOf,
  refuses,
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

const row = RowId.make("row-2")
/** The reader's refusal of a damaged file, whose sheets it could not list. */
const damaged = RefusedFile.make({
  problem: FileProblem.make({
    kind: "Unreadable",
    fileName: chosenFile.name,
    problem: "The workbook is damaged.",
    todo: "Save it again."
  }),
  sheets: O.none()
})
const refusalWords = O.some("The workbook is damaged. Save it again. Then choose the file again.")
describe("a tab that a test closes", () => {
  // Breaks when a closed tab keeps its registry: an atom let go later finds no `window` and fails whichever test runs.
  it.live(
    "leaves no atom to be let go after its window is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* openDevice()
      const tab = yield* openTab({ online: false })
      yield* tab.opened
      const { localRegistry } = tab.runtime
      expect(localRegistry.getNodes().size).toBeGreaterThan(0)
      closeTabs()
      expect(localRegistry.getNodes().size).toBe(0)
    })
  )
})

describe("saved work that cannot be opened", () => {
  // Breaks when the worker's reason is dropped: every one of them would read as a disk without space.
  it.live.each<{ readonly because: UnopenedBecause; readonly page: OfflineRefusal["reason"] }>([
    { because: "Newer", page: "Newer" },
    { because: "NotUpgraded", page: "NotUpgraded" },
    { because: "NotOpened", page: "Unopened" }
  ])(
    "is kept and named $page, and opens once the worker can",
    Effect.fnUntraced(function* ({ because, page }): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.unopened, O.some(because))
      const tab = yield* openTab({ online: false })
      expect([pageOf(tab), stored(device)]).toEqual([page, whole])
      MutableRef.set(device.unopened, O.none())
      tab.runtime.openWorkspace("Local")
      yield* until(() => pageOf(tab) === "Draft")
      expect(device.erased).toEqual([])
    })
  )

  // Breaks when a draft that does not decode is taken for none: the page would ask for the file again.
  it.live.each<{ readonly because: RefusedBecause; readonly page: OfflineRefusal["reason"] }>([
    { because: "Unreadable", page: "Unopened" },
    { because: "Full", page: "Full" }
  ])(
    "is kept when the worker says $because to the first read",
    Effect.fnUntraced(function* ({ because, page }): Effect.fn.Return<void> {
      const device = yield* openDevice()
      refuses({ device, because, which: Command.guards.Read })
      const tab = yield* openTab({ online: false })
      expect([pageOf(tab), stored(device)]).toEqual([page, whole])
    })
  )
})

describe("a workbook", () => {
  // Breaks when the app's own suggestion is read without a word, or a restart forgets that nobody chose yet.
  it.live(
    "with two sheets of rows asks which one, also after a restart, and reads the one pressed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      expect(questionOf(tab)).toMatchObject(
        O.some({ fileName: "yard.xlsx", suggested: O.some("Notes"), sheets: [{ name: "Notes" }, { name: "Items" }] })
      )
      tab.close()
      const again = yield* openTab({ online: false })
      expect([pageOf(again), stages(device)]).toEqual(["Question", 0])
      again.runtime.readSheet("Items")
      yield* until(() => pageOf(again) === "Draft")
      const { source } = device.draft.pipe(MutableRef.get, O.getOrThrow)
      expect([source.start.head.sheet, stages(device), stored(device)]).toEqual([O.some("Items"), 1, whole])
    })
  )

  // Breaks when a question is asked that has one answer.
  it.live(
    "with rows on one sheet opens at once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(A.drop(twoSheets, 1)))
      yield* chooses(tab)
      expect([pageOf(tab), stages(device)]).toEqual(["Draft", 1])
    })
  )

  // Breaks when one refused sheet lets the whole workbook go: its other sheets could not be read any more.
  it.live(
    "asks again, with the reason and no suggestion, when the pressed sheet is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      const question = questionOf(tab).pipe(O.filter(Question.$is("Sheet")), O.getOrThrow)
      const refusal = RefusedFile.make({ problem: damaged.problem, sheets: O.some(question.sheets) })
      MutableRef.set(device.reader, () => Effect.fail(refusal))
      tab.runtime.readSheet("Items")
      yield* rest
      yield* tab.opened
      expect(seen(tab)).toMatchObject({ page: "Question", says: O.some("The workbook is damaged. Save it again.") })
      expect(questionOf(tab)).toMatchObject(O.some({ suggested: O.none(), sheets: question.sheets }))
      MutableRef.set(device.reader, readAs(twoSheets))
      tab.runtime.readSheet("Notes")
      yield* until(() => pageOf(tab) === "Draft")
      expect(stages(device)).toBe(1)
    })
  )

  // Breaks when the reader's advice is repeated where the file it asks for cannot be chosen.
  it.live(
    "names the online import beside a refused sheet where this browser takes no new file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      const question = questionOf(tab).pipe(O.filter(Question.$is("Sheet")), O.getOrThrow)
      MutableRef.set(device.site, { kind: "Granted", role: "editor", noNewFiles: true })
      tab.runtime.openWorkspace("Recheck")
      yield* tab.opened
      const refusal = RefusedFile.make({ problem: damaged.problem, sheets: O.some(question.sheets) })
      MutableRef.set(device.reader, () => Effect.fail(refusal))
      tab.runtime.readSheet("Items")
      yield* until(() => O.isSome(seen(tab).says))
      yield* tab.opened
      const says =
        "The workbook is damaged. Pick another sheet. With edit access, you can also mend the file and import it online."
      expect(seen(tab)).toMatchObject({ page: "Question", says: O.some(says) })
    })
  )

  // Breaks when the unread workbook stays behind: no other file could be chosen.
  it.live(
    "is let go when the person wants another file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      tab.runtime.leaveQuestion()
      yield* until(() => pageOf(tab) === "File choice")
      expect(stored(device)).toEqual(empty)
      MutableRef.set(device.reader, readAs([]))
      yield* chooses(tab)
      expect(pageOf(tab)).toBe("Draft")
    })
  )
})

describe("a file that did not become a draft", () => {
  // Breaks when a refused file stays the browser's one file, at once or after a restart.
  it.live(
    "gives the reader's own reason and makes room for another",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, () => Effect.fail(damaged))
      yield* chooses(tab)
      expect([seen(tab), stored(device)]).toMatchObject([{ page: "File choice", says: refusalWords }, empty])
      MutableRef.set(device.reader, readAs([]))
      yield* chooses(tab)
      expect(pageOf(tab)).toBe("Draft")
    })
  )

  // Breaks when the refusal after a restart locks the page: the same file would be read, and refused, for ever.
  it.live(
    "is let go too when it is refused after a restart",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      tab.close()
      MutableRef.set(device.reader, () => Effect.fail(damaged))
      const again = yield* openTab({ online: false })
      expect([seen(again), stored(device)]).toMatchObject([{ page: "File choice", says: refusalWords }, empty])
    })
  )

  // Breaks when the record names a file the browser did not take: every later choice would be refused.
  it.live(
    "is not named by the record when the browser had no room to keep it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.keepsFiles, false)
      yield* chooses(tab)
      const says = O.some('"yard.xlsx" was not kept on this device. Free some space, then choose the file again.')
      expect([seen(tab), stored(device), stages(device)]).toMatchObject([{ page: "File choice", says }, empty, 0])
      MutableRef.set(device.keepsFiles, true)
      yield* chooses(tab)
      expect(pageOf(tab)).toBe("Draft")
    })
  )

  // Breaks when a file no reader takes is first kept: on a full disk the person would be told to free space for it.
  it.live(
    "is refused for its size before it needs any room",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.keepsFiles, false)
      const file = new File([new Uint8Array(maxFileBytes.csv + 1)], "yard.csv")
      yield* takes({ tab, file })
      const { page, says } = seen(tab)
      expect([page, O.exists(says, Str.includes("cannot be read here")), stored(device)]).toEqual([
        "File choice",
        true,
        empty
      ])
    })
  )

  // Breaks when a file that is gone from its folder is taken for a full disk.
  it.live(
    "is asked for again when it was moved since the person chose it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.keepsFiles, false)
      const file = new File(["sku\n"], "yard.csv")
      vi.spyOn(file, "arrayBuffer").mockRejectedValue(new DOMException("gone", "NotFoundError"))
      yield* takes({ tab, file })
      const says = O.some('"yard.csv" was moved or changed since you chose it. Choose the file again.')
      expect([seen(tab), stored(device)]).toMatchObject([{ page: "File choice", says }, empty])
    })
  )

  // Breaks when a refused first save counts as a draft, or leaves its file behind.
  it.live(
    "leaves nothing half saved when its rows could not be saved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      refuses({ device, because: "Full", which: isStage })
      yield* chooses(tab)
      const says = O.some(
        'The rows of "yard.xlsx" were not saved on this device, and nothing half saved is left. Free some space, then choose the file again.'
      )
      expect([seen(tab), stored(device)]).toMatchObject([{ page: "File choice", says }, empty])
      MutableRef.set(device.refuses, () => O.none())
      yield* chooses(tab)
      expect(pageOf(tab)).toBe("Draft")
    })
  )

  // Breaks when a cleared file is told apart from a file never chosen only by silence.
  it.live(
    "is asked for again when the browser cleared it before it was read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      tab.close()
      MutableHashMap.clear(device.files)
      const again = yield* openTab({ online: false })
      const says = O.some("The browser cleared your file before it was read. Choose it again.")
      expect([seen(again), stored(device)]).toMatchObject([{ page: "File choice", says }, empty])
    })
  )

  // Breaks when a browser that takes no new file asks for the cleared one again.
  it.live(
    "is to be imported online when the browser cleared it and takes no new file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* prepared()
      MutableRef.set(device.reader, readAs(twoSheets))
      yield* chooses(tab)
      MutableRef.set(device.site, { kind: "Granted", role: "editor", noNewFiles: true })
      MutableHashMap.clear(device.files)
      tab.runtime.openWorkspace("Recheck")
      yield* until(() => pageOf(tab) === "File choice")
      const says = O.some(
        "The browser cleared your file before it was read. With edit access, you can import the file online."
      )
      expect([seen(tab), stored(device)]).toMatchObject([{ page: "File choice", says }, empty])
    })
  )
})

describe("a draft whose stores disagree", () => {
  // Breaks when the page reads the kept file again without a word: the person's changes would be gone unnoticed.
  it.live(
    "is named as cleared until the person says that they know",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.draft, O.none())
      const tab = yield* openTab({ online: false })
      tab.close()
      const again = yield* openTab({ online: false })
      expect(questionOf(again)).toMatchObject(O.some({ draftId: device.draftId, importId: O.none() }))
      expect([device.erased, stages(device), stored(device)]).toEqual([[], 0, { ...whole, draft: false }])
      again.runtime.leaveQuestion()
      yield* until(() => pageOf(again) === "File choice")
      expect(stored(device)).toEqual(empty)
    })
  )

  // Breaks when the record alone decides: a draft it does not name would be out of reach.
  it.live(
    "opens although the record names no file, and the record follows it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const source = yield* openDevice()
      const draft = MutableRef.get(source.draft)
      const device = yield* openDevice({ empty: true })
      MutableRef.set(device.draft, draft)
      const tab = yield* openTab({ online: false })
      expect([pageOf(tab), stored(device)]).toEqual(["Draft", { ...whole, files: 0 }])
      expect(O.flatMap(device.row(), ({ fileName }) => fileName)).toEqual(O.some("items_clean.csv"))
    })
  )
})

const retryOf = ({ runtime }: Tab) =>
  O.some(runtime.localRegistry.get(runtime.view)).pipe(
    O.filter(runtime.View.$is("Workspace")),
    O.flatMap(({ retry }) => retry)
  )

/** Lets the worker find room for one kind of command, as it does after it opened the last save for writing. */
const makesRoomFor = (input: {
  readonly device: Pick<Device, "access" | "refuses">
  readonly which: Parameters<typeof refuses>[0]["which"]
}) =>
  MutableRef.set(input.device.refuses, (command) => {
    if (input.which(command)) MutableRef.set(input.device.access, "Writing")
    return O.none()
  })

const noRoom = "This device has no room to save. This is your last save. Free some space, then retry."

describe("a device without room", () => {
  // Breaks when only the page's own read or press tells it: the feed and the sender write too, and once one of them is
  // refused nothing is sent any more, while the page names no way on.
  it.live(
    "offers a Retry once a write nobody pressed for was refused, and no more after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      const { localRegistry, ownerAccess } = tab.runtime
      const roomy = yield* drawnBy(tab)
      expect(buttons(roomy)).not.toContain("Retry")
      MutableRef.set(device.access, "Reading")
      O.getOrThrow(A.last(device.workers)).announce()
      yield* until(() => localRegistry.get(ownerAccess) === "Reading")
      const html = yield* drawnBy(tab)
      expect(html).toContain(noRoom)
      expect(buttons(html)).toContain("Retry")
      MutableRef.set(device.access, "Writing")
      tab.runtime.openWorkspace("Local")
      yield* tab.opened
      const after = yield* drawnBy(tab)
      expect(after).not.toContain("no room")
      expect(buttons(after)).not.toContain("Retry")
    })
  )

  // Breaks when the page calls a last save saved work, or refuses an edit before the worker had the chance to try it.
  it.live(
    "shows the last save, and tries an edit all the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.access, "Reading")
      const tab = yield* openTab({ online: false })
      expect(seen(tab)).toMatchObject({ page: "Draft", lastSaveOnly: true })
      makesRoomFor({ device, which: Command.guards.Continue })
      tab.runtime.send(typed(device))
      yield* tab.opened
      expect(A.countBy(device.commands, Command.guards.Continue)).toBe(1)
      expect(seen(tab)).toMatchObject({ page: "Draft", lastSaveOnly: false })
    })
  )

  // Breaks when the page keeps what the worker said before the save: it would say that there is no room beside a file
  // it has just saved.
  it.live(
    "says that a file is saved once the worker found room for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice({ empty: true })
      MutableRef.set(device.access, "Reading")
      const tab = yield* openTab({ online: false })
      makesRoomFor({ device, which: Command.guards.Stage })
      tab.runtime.chooseFile(new File(["sku\nSHH-9574\n"], "items_clean.csv"))
      yield* until(() => seen(tab).page === "Draft")
      expect(seen(tab)).toEqual({ page: "Draft", says: O.none(), retry: false, lastSaveOnly: false })
    })
  )

  // Breaks when an answer alone counts as room: a press that changes nothing is answered from a last save too.
  it.live(
    "still shows the last save after a press that changed nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.access, "Reading")
      const tab = yield* openTab({ online: false })
      const { revision } = device.draft.pipe(MutableRef.get, O.getOrThrow)
      const undo = Command.cases.Undo.make({ id: device.draftId, revision })
      tab.runtime.send({ id: SecureRandom.uuidV4Unsafe(), command: undo })
      yield* tab.opened
      expect(seen(tab)).toMatchObject({ page: "Draft", lastSaveOnly: true })
    })
  )

  // Breaks when a second greeting, which answers a tab that is just asking who serves it, sends its press twice.
  it.live(
    "sends a press once where the worker tells of its access while the tab asks for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      const worker = O.getOrThrow(A.last(device.workers))
      const other = new BroadcastChannel(worker.channel)
      other.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (data === "Discover") worker.announce()
      }
      tab.runtime.send(typed(device))
      yield* tab.opened
      other.close()
      expect(A.countBy(device.commands, Command.guards.Continue)).toBe(1)
      expect(seen(tab)).toEqual({ page: "Draft", says: O.none(), retry: false, lastSaveOnly: false })
    })
  )

  // Breaks when the page calls the save under a refused edit the last save, or offers its Retry while it works. Breaks
  // too when the words on sharing do not hear of the full disk: they would promise that the file is being sent.
  it.live(
    "knows that the worker cannot write beside a refused edit, and that it can again after its Retry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      const { localRegistry, ownerAccess } = tab.runtime
      MutableRef.set(device.refuses, (command) => {
        if (!Command.guards.Continue(command)) return O.none()
        MutableRef.set(device.access, "Reading")
        return O.some("Full")
      })
      tab.runtime.send(typed(device))
      yield* tab.opened
      expect(localRegistry.get(ownerAccess)).toBe("Reading")
      const refused = "Not saved. Check free space and retry. The previous save is still on this device."
      expect(seen(tab)).toMatchObject({ says: O.some(refused), retry: true })
      // The refused value is on screen, so nothing there is the last save, and the words say once what to do.
      const html = yield* drawnBy(tab)
      expect(html).toContain(refused)
      expect(html).not.toMatch(/This is your last save|This device has no room/u)
      expect(A.filter(buttons(html), Str.startsWith("Re"))).toEqual(["Retry save", "Reopen last save"])
      makesRoomFor({ device, which: Command.guards.Continue })
      O.map(retryOf(tab), tab.runtime.send)
      const working = yield* drawnBy(tab)
      expect(working).toContain("Saving on this device…")
      expect(A.filter(buttons(working), Str.startsWith("Re"))).toEqual([])
      yield* tab.opened
      expect(seen(tab)).toMatchObject({ retry: false, lastSaveOnly: false })
      expect(localRegistry.get(ownerAccess)).toBe("Writing")
    })
  )

  // Breaks when a returning connection locks a page that has no room: its check would take the refused edit away.
  it.live(
    "keeps a refused edit with its Retry over a reconnect, and saves it once there is room",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      refuses({ device, because: "Full", which: Command.guards.Continue })
      MutableRef.set(device.unproved, O.some("NotOpened"))
      MutableRef.set(device.access, "Reading")
      const pressed = typed(device)
      tab.runtime.send(pressed)
      yield* tab.opened
      tab.reconnect()
      yield* tab.opened
      const says = O.some("Not saved. Your last change is still in this tab.")
      expect(seen(tab)).toEqual({ page: "Draft", says, retry: true, lastSaveOnly: true })
      const action = retryOf(tab)
      expect(O.map(action, ({ id }) => id)).toEqual(O.some(pressed.id))
      MutableRef.set(device.refuses, () => O.none())
      MutableRef.set(device.access, "Writing")
      O.map(action, tab.runtime.send)
      yield* tab.opened
      expect(seen(tab)).toEqual({ page: "Draft", says: O.none(), retry: false, lastSaveOnly: false })
      // The page is online now, so the draft is sent on after the edit.
      expect(A.findLast(device.commands, Command.guards.Continue)).toEqual(O.some(pressed.command))
    })
  )

  // Breaks when a read that is refused after a refused edit locks the page: the typed value would leave the screen.
  it.live(
    "keeps a refused edit on screen with its Retry, also where not even a read has room",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      refuses({ device, because: "Full", which: () => true })
      const pressed = typed(device)
      tab.runtime.send(pressed)
      yield* tab.opened
      const says = O.some("Not saved. Check free space and retry. The previous save is still on this device.")
      expect(seen(tab)).toEqual({ page: "Draft", says, retry: true, lastSaveOnly: false })
      // Retry sends the very press that was refused, under its own id, so the value is the one the person typed.
      const action = retryOf(tab)
      expect(O.map(action, ({ command, id }) => ({ command, id }))).toEqual(
        O.some({ command: pressed.command, id: pressed.id })
      )
      MutableRef.set(device.refuses, () => O.none())
      O.map(action, tab.runtime.send)
      yield* tab.opened
      expect(seen(tab)).toEqual({ page: "Draft", says: O.none(), retry: false, lastSaveOnly: false })
      expect(A.last(device.commands)).toEqual(O.some(pressed.command))
    })
  )
})

describe("an edit without an answer", () => {
  // Breaks when the open page says what a locked one does: that a retry shows what is saved. The page has just read
  // that, and its Retry sends the edit again.
  it.effect(
    "is called not saved once the page read the save before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // The page opens on the browser's clock. From then on it has the test's, which may not be behind.
      const now = TestClock.withLive(Clock.currentTimeMillis)
      yield* now.pipe(Effect.flatMap(TestClock.setTime))
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      yield* now.pipe(Effect.flatMap(TestClock.setTime))
      const { installPageRuntime } = yield* Effect.promise(() => import("@beep/browser/PageRuntime"))
      const clock = yield* Clock.Clock
      installPageRuntime(ManagedRuntime.make(Layer.succeed(Clock.Clock, clock)))
      const request = device.holdRequest()
      tab.runtime.send(typed(device))
      yield* request.reached
      yield* TestClock.adjust("3 minutes")
      yield* tab.opened
      const says = O.some("Not saved. Your last change is still in this tab.")
      expect(seen(tab)).toEqual({ page: "Draft", says, retry: true, lastSaveOnly: false })
    })
  )
})

describe("a worker that stops while a person types", () => {
  // Breaks when the page locks at once: the cell leaves the screen, and what it held was saved nowhere.
  it.live(
    "leaves the cell on screen until it is left, and only then locks the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      tab.runtime.typeInCell({ row, holds: () => true })
      A.forEach(device.workers, (worker) => worker.fail())
      yield* until(() => O.isSome(seen(tab).says))
      yield* rest
      expect(pageOf(tab)).toBe("Draft")
      tab.runtime.leaveCell(row)
      yield* until(() => pageOf(tab) === "Unopened")
      expect(stored(device)).toEqual(whole)
    })
  )
})

describe("the inventory check of a long file", () => {
  // Breaks when every round reads the whole file again to learn the same keys, or an edit is not looked at.
  it.live(
    "works out the keys of one revision once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice({ feed: true })
      const tab = yield* openTab({ online: false })
      yield* rest
      const rules = yield* Effect.promise(() => import("@inventory/catalog-web/Review/OfflineComparison.rules"))
      const reviews = vi.spyOn(rules, "comparedKeys")
      const rounds = Effect.replicateEffect(Effect.sync(tab.round).pipe(Effect.andThen(rest)), 3, { discard: true })
      yield* rounds
      expect(reviews).toHaveBeenCalledTimes(0)
      MutableRef.update(
        device.draft,
        O.map((now) => Draft.make(Struct.assign(now, { revision: now.revision + 1 })))
      )
      tab.runtime.send({ ...typed(device), id: SecureRandom.uuidV4Unsafe() })
      yield* tab.opened
      yield* rounds
      expect(reviews).toHaveBeenCalledTimes(1)
    })
  )

  // Breaks when the keys are kept by revision alone: a new file starts at the same one, and would be asked about the
  // items of the last.
  it.live(
    "works them out again for another file at the same revision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice({ feed: true })
      const tab = yield* openTab({ online: false })
      yield* rest
      const rules = yield* Effect.promise(() => import("@inventory/catalog-web/Review/OfflineComparison.rules"))
      const reviews = vi.spyOn(rules, "comparedKeys")
      const first = device.draft.pipe(MutableRef.getAndSet(O.none()))
      tab.runtime.send(typed(device))
      yield* until(() => O.isSome(questionOf(tab)))
      tab.runtime.leaveQuestion()
      yield* until(() => O.isNone(questionOf(tab)))
      yield* chooses(tab)
      device.draft.pipe(MutableRef.update(O.map((now) => Draft.make(Struct.assign(now, { reviewing: true })))))
      const second = device.draft.pipe(MutableRef.get, O.getOrThrow)
      expect(O.map(first, ({ revision }) => revision)).toEqual(O.some(second.revision))
      expect(reviews).toHaveBeenCalledTimes(0)
      tab.runtime.send(typed({ draftId: second.source.id }))
      yield* tab.opened
      yield* Effect.sync(tab.round).pipe(Effect.andThen(rest))
      expect(reviews).toHaveBeenCalledTimes(1)
    })
  )
})
