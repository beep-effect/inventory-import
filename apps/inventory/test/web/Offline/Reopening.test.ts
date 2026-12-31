/**
 * What the offline page does with the work a browser kept, after a stop halfway, a full disk or a cleared browser, and
 * the question a workbook asks before any of its sheets is a draft.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { afterEach, vi } from "vitest"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import type { RefusedBecause, Request, UnopenedBecause } from "@inventory/catalog-local/Draft"
import { Command, Draft } from "@inventory/catalog-local/Draft"

import { Question } from "../../../src/web/Offline/Recovery.rules.ts"
import type { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { closeTabs, openDevice, openTab, readAs, typed } from "../support/device.ts"
import { settle, until } from "../support/root.ts"

afterEach(() => {
  closeTabs()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type Device = Effect.Success<ReturnType<typeof openDevice>>
type Tab = Effect.Success<ReturnType<typeof openTab>>

const row = RowId.make("row-2")
const chosenFile = new File(["sku\nSHH-9574\n"], "yard.xlsx")
/** Gives the page its turns where nothing may happen. */
const rest = Effect.replicateEffect(settle, 20, { discard: true })
const isStage = Command.guards.Stage
const stages = ({ commands }: Device) => A.countBy(commands, isStage)
const refuses = (input: {
  readonly device: Device
  readonly because: RefusedBecause
  readonly which: (command: Request["command"]) => boolean
}) => MutableRef.set(input.device.refuses, (command) => O.liftPredicate(input.because, () => input.which(command)))

/** What the page shows in the place of the draft, and what it says beside it. */
const seen = ({ runtime }: Tab) => {
  const { localRegistry, view, View } = runtime
  const nothingSaid = { says: O.none<string>(), retry: false, lastSaveOnly: false }
  return View.$match(localRegistry.get(view), {
    Opening: () => ({ ...nothingSaid, page: "Opening" }),
    Locked: ({ problem }) => ({ ...nothingSaid, page: problem.reason }),
    Workspace: ({ asks, draft, lastSaveOnly, message, retry }) => {
      const withoutDraft = O.match(asks, { onNone: () => "File choice", onSome: () => "Question" })
      const page = O.match(draft, { onNone: () => withoutDraft, onSome: () => "Draft" })
      return { page, says: message, retry: O.isSome(retry), lastSaveOnly }
    }
  })
}
const pageOf = (tab: Tab) => seen(tab).page
const questionOf = ({ runtime }: Tab) =>
  runtime.View.$match(runtime.localRegistry.get(runtime.view), {
    Opening: () => O.none(),
    Locked: () => O.none(),
    Workspace: ({ asks }) => asks
  })

/** What the browser still has: the record's file and revision, the kept file and the draft. */
const stored = (device: Device) => ({
  named: O.exists(device.row(), ({ file }) => O.isSome(file)),
  saved: O.exists(device.row(), ({ revision }) => O.isSome(revision)),
  file: device.file.pipe(MutableRef.get, O.isSome),
  draft: device.draft.pipe(MutableRef.get, O.isSome)
})
const empty = { named: false, saved: false, file: false, draft: false }
const whole = { named: true, saved: true, file: true, draft: true }

/** The page of a prepared browser without a file. */
const prepared = Effect.fnUntraced(function* (): Effect.fn.Return<{ readonly device: Device; readonly tab: Tab }> {
  const device = yield* openDevice({ empty: true })
  const tab = yield* openTab({ online: false })
  return { device, tab }
})

/** Chooses a file and waits until the page rests again. */
const chooses = Effect.fnUntraced(function* (tab: Tab): Effect.fn.Return<void> {
  tab.runtime.chooseFile(chosenFile)
  yield* rest
  yield* tab.opened
})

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
const refusalWords = O.some("The workbook is damaged. Save it again.")
const twoSheets = [
  { name: "Notes", rowCount: 4 },
  { name: "Items", rowCount: 90 },
  { name: "Blank", rowCount: 0 }
]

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
      expect(seen(tab)).toMatchObject({ page: "Question", says: refusalWords })
      expect(questionOf(tab)).toMatchObject(O.some({ suggested: O.none(), sheets: question.sheets }))
      MutableRef.set(device.reader, readAs(twoSheets))
      tab.runtime.readSheet("Notes")
      yield* until(() => pageOf(tab) === "Draft")
      expect(stages(device)).toBe(1)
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
      MutableRef.set(device.file, O.none())
      const again = yield* openTab({ online: false })
      const says = O.some("The browser cleared your file before it was read. Choose it again.")
      expect([seen(again), stored(device)]).toMatchObject([{ page: "File choice", says }, empty])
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
      expect([pageOf(tab), stored(device)]).toEqual(["Draft", { ...whole, file: false }])
      expect(O.flatMap(device.row(), ({ fileName }) => fileName)).toEqual(O.some("items_clean.csv"))
    })
  )
})

describe("a device without room", () => {
  // Breaks when the page calls a last save saved work, or refuses an edit before the worker had the chance to try it.
  it.live(
    "shows the last save, and tries an edit all the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.access, "Reading")
      const tab = yield* openTab({ online: false })
      expect(seen(tab)).toMatchObject({ page: "Draft", lastSaveOnly: true })
      tab.runtime.send(typed(device))
      yield* tab.opened
      expect(A.countBy(device.commands, Command.guards.Continue)).toBe(1)
      expect(seen(tab)).toMatchObject({ page: "Draft", lastSaveOnly: false })
    })
  )

  // Breaks when a read that is refused after a refused edit locks the page: the typed value would leave the screen.
  it.live(
    "keeps a refused edit on screen with its Retry, also where not even a read has room",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      refuses({ device, because: "Full", which: () => true })
      tab.runtime.send(typed(device))
      yield* tab.opened
      const says = O.some("Not saved. Check free space and retry. The previous save is still on this device.")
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
