/**
 * When this device's copy of a shared draft goes, when it stays, and what a page stopped in between leaves behind.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { afterEach, vi } from "vitest"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { Command, Draft, Intent, SharingCommand } from "@inventory/catalog-local/Draft"

import { copyGoneSentence } from "../../../src/web/Offline/SharedWords.rules.ts"
import { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { confirmedImport } from "../support/confirmedImport.ts"
import {
  answered,
  asks,
  closeTabs,
  draftOwner as member,
  openDevice,
  openTab,
  readsOf,
  typed
} from "../support/device.ts"
import { frozen, sharedImport as importId, typeQuantity } from "../support/offlineDraft.ts"
import { settle, until } from "../support/root.ts"

afterEach(() => {
  closeTabs()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type Device = Effect.Success<ReturnType<typeof openDevice>>
type Tab = Effect.Success<ReturnType<typeof openTab>>

const tooLate = ChoiceDelivery.cases.Dropped.make({ recorded: O.none() })

/** A browser whose draft is an import that a colleague confirmed, before any tab is open. */
const confirmed = Effect.fnUntraced(function* (input: {
  readonly deliveries: ReadonlyArray<ChoiceDelivery>
  readonly stored: boolean
}): Effect.fn.Return<Device> {
  const device = yield* openDevice()
  MutableRef.set(
    device.shared,
    O.some(
      SharedDraft.make({
        draftId: device.draftId,
        sharing: Sharing.make({ state: SharingState.cases.Shared.make({ importId }), paused: false }),
        choices: A.map(input.deliveries, (delivery) =>
          SharedChoice.make({ id: SecureRandom.uuidV4Unsafe(), opening: 0, delivery })
        )
      })
    )
  )
  MutableRef.set(device.imported, O.some(confirmedImport({ stored: input.stored, status: "Imported" })))
  return device
})
const isKept = (device: Device) => O.exists(device.row(), ({ file }) => O.contains(file, device.draftId))
const isGone = (device: Device) =>
  device.draft.pipe(MutableRef.get, O.isNone) &&
  O.exists(device.row(), ({ file, leaving, revision }) => O.isNone(file) && O.isNone(revision) && !leaving)
const isRemoved = (device: Device) =>
  O.exists(device.row(), ({ handover }) => O.exists(handover, ({ removed }) => removed))
const letGoes = (device: Device) => A.countBy(device.commands, SharingCommand.guards.LetGo)
const isLeaving = (device: Device) => O.exists(device.row(), ({ leaving }) => leaving)
/** The import as it is while anyone may still confirm it. */
const openImport = confirmedImport({ stored: false, status: "Open" })
/** Another tab's press moves the draft on: the worker has it, and no page has heard of it. */
const movesOn = ({ draft }: Device) =>
  MutableRef.update(
    draft,
    O.map((now) => Draft.make(Struct.assign(now, { revision: now.revision + 1 })))
  )
/** The worker saves a typed value as a new choice, and no page has heard of it. */
const saves = (device: Device) => {
  const { id } = typed(device)
  const { draft, shared } = device
  movesOn(device)
  const press = Intent.make({
    id,
    tab: SecureRandom.uuidV4Unsafe(),
    revision: 0,
    after: O.none(),
    change: typeQuantity("3846")
  })
  MutableRef.update(
    draft,
    O.map((now) => Draft.make(Struct.assign(now, { pending: A.append(now.pending, press) })))
  )
  const choice = SharedChoice.make({ id, opening: 0, delivery: ChoiceDelivery.cases.Unsent.make({}) })
  MutableRef.update(
    shared,
    O.map((now) => SharedDraft.make(Struct.assign(now, { choices: A.append(now.choices, choice) })))
  )
}
const lastWorker = (device: Device) => O.getOrThrow(A.last(device.workers))
const outcomeOn = ({ runtime }: Tab) => runtime.localRegistry.get(runtime.outcome)
/** The choices the page names as missing from the import. */
const missing = (tab: Tab) => O.map(outcomeOn(tab), ({ omitted }) => A.map(omitted, ({ label }) => label))
const pageOf = ({ runtime }: Tab) => {
  const now = runtime.localRegistry.get(runtime.view)
  return runtime.View.$match(now, {
    Opening: () => "Opening",
    Locked: ({ problem }) => problem.reason,
    Workspace: ({ draft }) => O.match(draft, { onNone: () => "File choice", onSome: () => "Draft" })
  })
}
const messageOf = ({ runtime }: Tab) =>
  O.some(runtime.localRegistry.get(runtime.view)).pipe(
    O.filter(runtime.View.$is("Workspace")),
    O.flatMap(({ message }) => message)
  )
/** Gives the page its turns after an answer that must change nothing. */
const rest = Effect.replicateEffect(settle, 20, { discard: true })
/** Waits until the worker knows of the confirm the page has read, and the press that told it has ended. */
const reported = Effect.fnUntraced(function* (input: {
  readonly device: Device
  readonly tab: Tab
}): Effect.fn.Return<void> {
  const { device, tab } = input
  yield* until(() => A.some(device.commands, SharingCommand.guards.Opened))
  yield* until(() => O.exists(device.row(), ({ pressing }) => !pressing))
  yield* tab.opened
  yield* rest
})

describe("the copy of a draft whose import was confirmed", () => {
  // Breaks when the page never reads the import, or lets the copy go without naming what the import lacks.
  it.live(
    "goes once the Result was drawn here, and the missing choices stay named beside it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [tooLate], stored: true })
      const tab = yield* openTab({ online: true })
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
      const found = outcomeOn(tab)
      expect(O.map(found, ({ gone, omitted, result }) => [gone, omitted.length, result.importedBy])).toEqual(
        O.some([true, 1, "Lee Marsh"])
      )
      expect(device.erased).toHaveLength(1)
    })
  )

  // Breaks when the page ends the last draft of a browser that takes no new file by asking for another one.
  it.live(
    "sends the person to the online import where this browser takes no new file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.site, { kind: "Granted", role: "editor", noNewFiles: true })
      const tab = yield* openTab({ online: true })
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
      yield* until(() => O.isSome(messageOf(tab)))
      expect(messageOf(tab)).toEqual(
        O.some(
          "The import was confirmed and its Result was read on this device, so the copy here is gone. With edit access, you can import another file online."
        )
      )
    })
  )

  // Breaks when the choice of another file still finds the old one.
  it.live(
    "makes room for another file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const tab = yield* openTab({ online: true })
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
      tab.runtime.chooseFile(new File(["sku\nSHH-9574\n"], "items_clean.csv"))
      yield* until(() => O.exists(device.row(), ({ file }) => O.isSome(file)))
      expect(isKept(device)).toBe(false)
    })
  )

  // Breaks when an answered request counts as a Result that was read.
  it.live(
    "stays while the page that has the Result is not drawn, and goes when it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.draws, false)
      const tab = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(tab)))
      yield* rest
      expect([isKept(device), letGoes(device)]).toEqual([true, 0])
      MutableRef.set(device.draws, true)
      tab.look()
      yield* until(() => isGone(device))
    })
  )

  // Breaks when "confirmed" alone is enough to let go.
  it.live(
    "stays while the Result is not stored, and while the import cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: false })
      const tab = yield* openTab({ online: true })
      yield* answered({ device, after: 0 })
      MutableRef.set(device.imported, O.none())
      yield* asks({ device, act: tab.look })
      expect([isKept(device), letGoes(device), O.isSome(outcomeOn(tab))]).toEqual([true, 0, false])
    })
  )

  // Breaks when the Result of an import that was taken back since counts as the import's Result.
  it.live(
    "stays when the import was taken back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.imported, O.some(confirmedImport({ stored: true, status: "TakenBack" })))
      const tab = yield* openTab({ online: true })
      yield* answered({ device, after: 0 })
      expect([isKept(device), letGoes(device), O.isSome(outcomeOn(tab))]).toEqual([true, 0, false])
    })
  )

  // Breaks when a choice whose answer was lost is deleted before the import said what became of it.
  it.live(
    "stays until the import has answered every choice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const uncertain = ChoiceDelivery.cases.Sent.make({ sent: yield* frozen() })
      const device = yield* confirmed({ deliveries: [uncertain], stored: true })
      const tab = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(tab)))
      yield* rest
      expect([isKept(device), letGoes(device)]).toEqual([true, 0])
      O.map(O.all({ record: MutableRef.get(device.shared), worker: A.last(device.workers) }), ({ record, worker }) =>
        worker.tell(
          SharedDraft.make({
            draftId: record.draftId,
            sharing: record.sharing,
            choices: A.map(record.choices, ({ id, opening }) => SharedChoice.make({ id, opening, delivery: tooLate }))
          })
        )
      )
      yield* until(() => isGone(device))
      expect(O.map(outcomeOn(tab), ({ omitted }) => omitted.length)).toEqual(O.some(1))
    })
  )

  // Breaks when the page takes the worker's word for done and erases the file of a draft that stayed.
  it.live(
    "stays when a choice is sent just before the worker is asked, and goes once that one is answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const waiting = ChoiceDelivery.cases.Unsent.make({})
      const device = yield* confirmed({ deliveries: [waiting], stored: true })
      const frame = device.holdFrame()
      const tab = yield* openTab({ online: true })
      yield* frame.reached
      yield* reported({ device, tab })
      const asked = device.holdRequest()
      yield* frame.release
      yield* asked.reached
      const record = device.shared.pipe(MutableRef.get, O.getOrThrow)
      const worker = lastWorker(device)
      const tell = (delivery: ChoiceDelivery) =>
        worker.tell(
          SharedDraft.make({
            draftId: record.draftId,
            sharing: record.sharing,
            choices: A.map(record.choices, ({ id, opening }) => SharedChoice.make({ id, opening, delivery }))
          })
        )
      tell(ChoiceDelivery.cases.Sent.make({ sent: yield* frozen() }))
      yield* asked.release
      yield* rest
      expect([pageOf(tab), isKept(device), letGoes(device), device.erased]).toEqual(["Draft", true, 1, []])
      tell(tooLate)
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
    })
  )

  // Breaks when a member who may only look deletes the draft.
  it.live(
    "stays for a viewer, who still reads the Result",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.site, { kind: "Granted", role: "viewer" })
      const tab = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(tab)))
      yield* rest
      expect([isKept(device), letGoes(device)]).toEqual([true, 0])
    })
  )

  // Breaks when the page asks only after an event of its own: the Result of a colleague's confirm then waits for a click.
  it.live(
    "goes from a page left open and untouched, once a colleague confirms",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const server = MutableRef.getAndSet(device.imported, O.some(openImport))
      const tab = yield* openTab({ online: true })
      yield* answered({ device, after: 0 })
      const reads = () => readsOf(device)
      const before = reads()
      yield* asks({ device, act: tab.round })
      expect(reads()).toBe(before + 1)
      MutableRef.set(device.imported, server)
      tab.isSeen(false)
      tab.round()
      yield* rest
      tab.isSeen(true)
      expect([reads(), isKept(device)]).toEqual([before + 1, true])
      // The copy stays while nothing is drawn, so that only the page's own knowledge ends the questions.
      MutableRef.set(device.draws, false)
      tab.round()
      yield* until(() => O.isSome(outcomeOn(tab)))
      tab.round()
      yield* rest
      expect([reads(), isKept(device)]).toEqual([before + 2, true])
      MutableRef.set(device.draws, true)
      tab.look()
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
    })
  )

  // Breaks when a page without a connection, or one that knows of the removal, keeps asking for the import.
  it.live(
    "is not asked about without a connection, nor after the import was removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.imported, O.some(openImport))
      const tab = yield* openTab({ online: true })
      yield* answered({ device, after: 0 })
      const reads = () => readsOf(device)
      MutableRef.set(device.removed, true)
      tab.round()
      yield* until(() => tab.runtime.localRegistry.get(tab.runtime.removedOnline))
      yield* rest
      const before = reads()
      tab.round()
      yield* rest
      expect(reads()).toBe(before)
      const offline = yield* openTab({ online: false })
      offline.round()
      yield* rest
      expect(reads()).toBe(before)
    })
  )

  // Breaks when only the offline page's own reading counts.
  it.live(
    "goes without a connection when the online Review showed the Result on this device",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.imported, O.none())
      const tab = yield* openTab({ online: true })
      yield* until(() => O.exists(device.row(), ({ handover }) => O.isSome(handover)))
      const { noteImport } = yield* Effect.promise(() => import("../../../src/web/Offline/Handover.browser.ts"))
      yield* noteImport({ member, importId, opening: 1, resultShown: true })
      tab.close()
      const later = yield* openTab({ online: false })
      yield* until(() => isGone(device) && pageOf(later) === "File choice")
    })
  )

  // Breaks when the other tab keeps showing a draft that is gone.
  it.live(
    "goes from a second tab too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.draws, false)
      const first = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(first)))
      const second = yield* openTab({ online: false })
      expect(pageOf(second)).toBe("Draft")
      MutableRef.set(device.draws, true)
      first.look()
      yield* until(() => isGone(device))
      second.hearIndex()
      yield* until(() => pageOf(second) === "File choice")
      const says = () =>
        second.runtime.View.$match(second.runtime.localRegistry.get(second.runtime.view), {
          Opening: () => O.none<string>(),
          Locked: () => O.none<string>(),
          Workspace: ({ message }) => message
        })
      expect(says()).toEqual(O.some(copyGoneSentence({ noNewFiles: false })))
      // Breaks when a read of the page's own ends the note: this tab's worker takes over, and it reads once more.
      const reads = () => A.countBy(device.commands, Command.guards.Read)
      const before = reads()
      first.close()
      lastWorker(device).announce()
      yield* until(() => reads() === before + 1)
      yield* second.opened
      yield* rest
      expect(says()).toEqual(O.some(copyGoneSentence({ noNewFiles: false })))
    })
  )

  // Breaks when the copy goes while another tab waits for the answer to a press, whose choice would go with it.
  it.live(
    "stays while another tab has a press under way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.draws, false)
      const first = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(first)))
      const second = yield* openTab({ online: false })
      const gate = device.holdRequest()
      second.runtime.send(typed(device))
      yield* gate.reached
      MutableRef.set(device.draws, true)
      yield* asks({ device, act: first.look })
      expect([isKept(device), letGoes(device)]).toEqual([true, 0])
    })
  )

  // Breaks when only a changed draft or record is worth another attempt: a press that failed changes neither, and the
  // page says that the copy goes until a reload.
  it.live(
    "goes after another tab's press that saved nothing had stopped it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.draws, false)
      const first = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(first)))
      yield* reported({ device, tab: first })
      const second = yield* openTab({ online: false })
      const gate = device.holdRequest()
      second.runtime.send(typed(device))
      yield* gate.reached
      first.hearIndex()
      MutableRef.set(device.draws, true)
      yield* asks({ device, act: first.look })
      expect([isKept(device), letGoes(device)]).toEqual([true, 0])
      yield* gate.release
      yield* until(() => O.exists(device.row(), ({ pressing }) => !pressing))
      first.hearIndex()
      yield* until(() => isGone(device) && pageOf(first) === "File choice")
    })
  )

  // Breaks when the worker deletes whatever draft it has: the other tab's choice goes, and the Result never named it.
  it.live(
    "stays when another tab saved a choice after the mark, and goes once that choice is named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const frame = device.holdFrame()
      const tab = yield* openTab({ online: true })
      yield* frame.reached
      yield* reported({ device, tab })
      const asked = device.holdRequest()
      yield* frame.release
      yield* asked.reached
      expect(isLeaving(device)).toBe(true)
      saves(device)
      // The page draws nothing more, so the choice cannot be read.
      MutableRef.set(device.draws, false)
      yield* asked.release
      yield* until(() => !isLeaving(device))
      yield* rest
      expect([pageOf(tab), isKept(device), device.erased]).toEqual(["Draft", true, []])
      expect(O.map(outcomeOn(tab), ({ omitted }) => omitted.length)).toEqual(O.some(1))
      MutableRef.set(device.draws, true)
      tab.look()
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
      expect(O.map(outcomeOn(tab), ({ omitted }) => omitted.length)).toEqual(O.some(1))
    })
  )

  // Breaks when only a change of the choices is worth another attempt: the page then says that the copy goes, and it
  // stays until a reload.
  it.live(
    "goes after another tab's press that changed no choice had stopped it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const frame = device.holdFrame()
      const tab = yield* openTab({ online: true })
      yield* frame.reached
      yield* reported({ device, tab })
      const asked = device.holdRequest()
      yield* frame.release
      yield* asked.reached
      movesOn(device)
      yield* asked.release
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
      expect(letGoes(device)).toBe(2)
    })
  )

  // Breaks when a refusal ends every attempt until a reload, or when each round asks the worker once more.
  it.live(
    "is let go again by the page's next round after the worker refused, once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const attempts = MutableRef.make(0)
      MutableRef.set(device.refuses, (command) => {
        if (!SharingCommand.guards.LetGo(command)) return O.none()
        MutableRef.update(attempts, Num.increment)
        return O.some("Refused")
      })
      const tab = yield* openTab({ online: true })
      yield* until(() => MutableRef.get(attempts) === 1)
      const round = Effect.sync(tab.round).pipe(Effect.andThen(rest), Effect.andThen(tab.opened))
      yield* rest
      expect([pageOf(tab), MutableRef.get(attempts)]).toEqual(["Draft", 1])
      yield* Effect.replicateEffect(round, 3, { discard: true })
      expect([isKept(device), MutableRef.get(attempts)]).toEqual([true, 2])
    })
  )

  /** A tab that a colleague's confirm reaches while a cell of the review holds a typed text. */
  const reachedWhileTyping = Effect.fnUntraced(function* (holds: () => boolean): Effect.fn.Return<{
    readonly device: Device
    readonly row: RowId
    readonly tab: Tab
  }> {
    const device = yield* confirmed({ deliveries: [], stored: true })
    const server = MutableRef.getAndSet(device.imported, O.some(openImport))
    const tab = yield* openTab({ online: true })
    yield* answered({ device, after: 0 })
    const row = RowId.make("row-2")
    tab.runtime.typeInCell({ row, holds })
    MutableRef.set(device.imported, server)
    tab.round()
    yield* until(() => O.isSome(outcomeOn(tab)))
    yield* rest
    return { device, row, tab }
  })
  const opens = (device: Device) => A.countBy(device.commands, SharingCommand.guards.Opened)

  // Breaks when the page works on its own while a cell holds typed text: the cell is disabled, saves nothing when it is
  // left, and its text goes with the copy unnamed.
  it.live(
    "stays while a person types, and goes once the value they typed is saved and named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, row, tab } = yield* reachedWhileTyping(() => true)
      expect([opens(device), letGoes(device), isKept(device)]).toEqual([0, 0, true])
      tab.runtime.send(typed(device))
      saves(device)
      tab.runtime.leaveCell(row)
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
      expect(missing(tab)).toEqual(O.some(["Quantity on hand, row 2: 3846"]))
    })
  )

  // Breaks when the list is read before the draft with the press is on screen: it says "An earlier choice", and the copy
  // that could name the value goes.
  it.live(
    "names the value typed while an older choice got its answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const uncertain = ChoiceDelivery.cases.Sent.make({ sent: yield* frozen() })
      const device = yield* confirmed({ deliveries: [uncertain], stored: true })
      const tab = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(tab)))
      yield* reported({ device, tab })
      const row = RowId.make("row-2")
      tab.runtime.typeInCell({ row, holds: () => true })
      const record = device.shared.pipe(MutableRef.get, O.getOrThrow)
      const choices = A.map(record.choices, ({ id, opening }) => SharedChoice.make({ id, opening, delivery: tooLate }))
      lastWorker(device).tell(SharedDraft.make(Struct.assign(record, { choices })))
      yield* rest
      expect(isKept(device)).toBe(true)
      tab.runtime.send(typed(device))
      saves(device)
      tab.runtime.leaveCell(row)
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
      expect(missing(tab)).toEqual(O.some(["An earlier choice", "Quantity on hand, row 2: 3846"]))
    })
  )

  // Breaks when a cell that was only looked into, or taken off the screen, keeps the copy for good.
  it.live(
    "goes when the cell holds its saved value again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const text = MutableRef.make("38")
      const { device, tab } = yield* reachedWhileTyping(() => MutableRef.get(text) !== "3845")
      expect([letGoes(device), isKept(device)]).toEqual([0, true])
      MutableRef.set(text, "3845")
      tab.look()
      yield* until(() => isGone(device))
    })
  )

  // Breaks when a change that was not saved is thrown away with the copy, before the person retried it.
  it.live(
    "stays while a change of this tab waits for Retry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.draws, false)
      const tab = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(tab)))
      yield* tab.opened
      device.hasRoom(false)
      tab.runtime.send(typed(device))
      yield* tab.opened
      device.hasRoom(true)
      MutableRef.set(device.draws, true)
      yield* asks({ device, act: tab.look })
      expect([isKept(device), letGoes(device)]).toEqual([true, 0])
    })
  )

  // Breaks when the list is read before the draft is back on screen: it is empty then, and the copy goes with its choices.
  it.live(
    "keeps the missing choices named while the last save is reopened",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [tooLate], stored: true })
      // The worker heard of the confirm already, so nothing else makes the page read the list again.
      MutableRef.update(
        device.shared,
        O.map((record) => SharedDraft.make(Struct.assign(record, { opening: 1 })))
      )
      MutableRef.set(device.draws, false)
      const tab = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(tab)))
      yield* tab.opened
      device.hasRoom(false)
      tab.runtime.send(typed(device))
      yield* tab.opened
      device.hasRoom(true)
      const server = MutableRef.getAndSet(device.imported, O.none())
      MutableRef.set(device.draws, true)
      yield* asks({ device, act: () => tab.runtime.openWorkspace("Local") })
      yield* tab.opened
      expect([isKept(device), O.map(outcomeOn(tab), ({ omitted }) => omitted.length)]).toEqual([true, O.some(1)])
      MutableRef.set(device.imported, server)
      tab.look()
      yield* until(() => isGone(device))
      expect(O.map(outcomeOn(tab), ({ omitted }) => omitted.length)).toEqual(O.some(1))
    })
  )

  // Breaks when the browser's index is not asked again, so that a tab with an old view of it deletes the draft.
  it.live(
    "stays when the index does not say that the Result was read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const { letGo } = yield* Effect.promise(() => import("../../../src/web/Offline/LettingGo.browser.ts"))
      const { enrollment } = O.getOrThrow(device.row())
      const draft = device.draft.pipe(MutableRef.get, O.getOrThrow)
      const owner = { share: () => Effect.fail(OfflineRefusal.make({ reason: "Save" })) }
      const went = yield* letGo({ expected: enrollment, owner, draft, resultShown: false })
      expect([went, isKept(device)]).toEqual([false, true])
    })
  )
})

describe("the copy of a draft whose import was removed online", () => {
  // Breaks when the page takes any failed read for a removal, never says so, or lets the copy go.
  it.live(
    "stays, and the page says so only on the server's own word",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [ChoiceDelivery.cases.Unsent.make({})], stored: false })
      const server = MutableRef.getAndSet(device.imported, O.none())
      const tab = yield* openTab({ online: true })
      const saysRemoved = () => tab.runtime.localRegistry.get(tab.runtime.removedOnline)
      yield* answered({ device, after: 0 })
      expect(saysRemoved()).toBe(false)
      MutableRef.set(device.removed, true)
      yield* asks({ device, act: tab.look })
      expect([saysRemoved(), isKept(device), letGoes(device)]).toEqual([true, true, 0])
      // A server that cannot be read later takes nothing back, and one that has the import does.
      MutableRef.set(device.removed, false)
      yield* asks({ device, act: tab.look })
      expect(saysRemoved()).toBe(true)
      MutableRef.set(device.imported, server)
      tab.look()
      yield* until(() => !saysRemoved())
      expect(O.flatMap(device.row(), ({ handover }) => O.map(handover, ({ removed }) => removed))).toEqual(
        O.some(false)
      )
    })
  )

  // Breaks when a look that came while the page was still reading is forgotten: the page asks for a removed import no
  // more by itself, so it would go on saying so until the next look.
  it.live(
    "is no longer called removed when the person looked again during a slow read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [ChoiceDelivery.cases.Unsent.make({})], stored: false })
      const server = MutableRef.getAndSet(device.imported, O.none())
      MutableRef.set(device.removed, true)
      const tab = yield* openTab({ online: true })
      const saysRemoved = () => tab.runtime.localRegistry.get(tab.runtime.removedOnline)
      yield* until(saysRemoved)
      yield* answered({ device, after: 0 })
      const before = readsOf(device)
      MutableRef.set(device.removed, false)
      const answer = device.holdImport()
      tab.look()
      yield* answer.reached
      MutableRef.set(device.imported, server)
      tab.look()
      tab.look()
      expect(readsOf(device)).toBe(before + 1)
      yield* answer.release
      yield* answered({ device, after: before + 1 })
      expect([saysRemoved(), readsOf(device)]).toEqual([false, before + 2])
    })
  )

  // Breaks when only a look after the page knew of the removal counts: the one that came while it was being read is lost.
  it.live(
    "is no longer called removed when the person looked again during the read that found it gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [ChoiceDelivery.cases.Unsent.make({})], stored: false })
      const tab = yield* openTab({ online: true })
      yield* answered({ device, after: 0 })
      const before = readsOf(device)
      const server = MutableRef.getAndSet(device.imported, O.none())
      MutableRef.set(device.removed, true)
      const answer = device.holdImport()
      tab.look()
      yield* answer.reached
      MutableRef.set(device.removed, false)
      MutableRef.set(device.imported, server)
      tab.look()
      yield* answer.release
      yield* answered({ device, after: before + 1 })
      expect([tab.runtime.localRegistry.get(tab.runtime.removedOnline), readsOf(device)]).toEqual([false, before + 2])
    })
  )

  // Breaks when a page that said the import is gone still holds the copy after it has read that import's Result.
  it.live(
    "goes after all once this page has read the import again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const server = MutableRef.getAndSet(device.imported, O.none())
      MutableRef.set(device.removed, true)
      const tab = yield* openTab({ online: true })
      yield* until(() => tab.runtime.localRegistry.get(tab.runtime.removedOnline))
      yield* rest
      tab.hearIndex()
      expect([isKept(device), letGoes(device)]).toEqual([true, 0])
      MutableRef.set(device.removed, false)
      MutableRef.set(device.imported, server)
      tab.look()
      yield* until(() => isGone(device) && pageOf(tab) === "File choice")
    })
  )

  /** Someone takes the confirm back, opens the import again and removes it, and this page hears it from the server. */
  const remove = Effect.fnUntraced(function* (input: {
    readonly device: Device
    readonly tab: Tab
  }): Effect.fn.Return<void> {
    const { device, tab } = input
    yield* answered({ device, after: 0 })
    MutableRef.set(device.removed, true)
    tab.look()
    yield* until(() => tab.runtime.localRegistry.get(tab.runtime.removedOnline))
    assertNone(outcomeOn(tab))
  })

  /** The viewer may edit again and presses Resume. */
  const resume = Effect.fnUntraced(function* (input: {
    readonly device: Device
    readonly tab: Tab
  }): Effect.fn.Return<void> {
    const { device, tab } = input
    MutableRef.set(device.site, { kind: "Granted", role: "editor" })
    const heard = MutableRef.get(device.importsRead)
    tab.runtime.resumeSharing()
    yield* tab.opened
    // An older question may still be without its answer.
    yield* until(() => MutableRef.get(device.importsRead) > heard)
    yield* rest
    expect([pageOf(tab), tab.runtime.localRegistry.get(tab.runtime.removedOnline)]).toEqual(["Draft", true])
    assertNone(outcomeOn(tab))
  })

  // Breaks when a Result read in the online Review still lets the copy go after the import is gone.
  it.live(
    "stays after Resume although the online Review had shown its Result",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      // The worker heard of the confirm already, so nothing keeps the copy until the import is read again.
      MutableRef.update(
        device.shared,
        O.map((record) => SharedDraft.make(Struct.assign(record, { opening: 1 })))
      )
      MutableRef.set(device.imported, O.none())
      MutableRef.set(device.site, { kind: "Granted", role: "viewer" })
      const tab = yield* openTab({ online: true })
      yield* until(() => O.exists(device.row(), ({ handover }) => O.isSome(handover)))
      const { noteImport } = yield* Effect.promise(() => import("../../../src/web/Offline/Handover.browser.ts"))
      yield* noteImport({ member, importId, opening: 1, resultShown: true })
      tab.hearIndex()
      yield* rest
      yield* remove({ device, tab })
      // The online tab has not heard of the removal. It still shows the old Result and notes it once more.
      yield* noteImport({ member, importId, opening: 1, resultShown: true })
      tab.hearIndex()
      yield* resume({ device, tab })
      expect([isKept(device), letGoes(device), device.erased]).toEqual([true, 0, []])
      yield* noteImport({ member, importId, opening: 1, resultShown: true })
      tab.hearIndex()
      yield* rest
      expect([isKept(device), letGoes(device), device.erased]).toEqual([true, 0, []])
      // Without a connection the page cannot ask the server again. Only the browser's index knows of the removal.
      tab.close()
      const again = yield* openTab({ online: false })
      yield* again.opened
      yield* rest
      expect([pageOf(again), isKept(device), letGoes(device), device.erased]).toEqual(["Draft", true, 0, []])
    })
  )

  // Breaks when an answer from before the removal, which came after it, says that the import is there again.
  it.live(
    "stays removed when an older answer of the server comes late",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.site, { kind: "Granted", role: "viewer" })
      const answer = device.holdImport()
      const tab = yield* openTab({ online: true })
      yield* answer.reached
      MutableRef.set(device.removed, true)
      yield* resume({ device, tab })
      expect(isRemoved(device)).toBe(true)
      yield* answer.release
      yield* answered({ device, after: 0 })
      expect([isRemoved(device), isKept(device), letGoes(device)]).toEqual([true, true, 0])
    })
  )

  // Breaks when only the page that heard of the removal says so: turning off offline access then promises that the
  // import stays online, and deletes the only copy.
  it.live(
    "is still said to be the only one after a reload without a connection, and in another tab",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: false })
      const tab = yield* openTab({ online: true })
      yield* answered({ device, after: 0 })
      const { forgetResult } = yield* Effect.promise(() => import("../../../src/web/Offline/Handover.browser.ts"))
      yield* Effect.orDie(forgetResult({ member, importId }))
      const saysRemoved = (shown: Tab) => shown.runtime.localRegistry.get(shown.runtime.removedOnline)
      expect(saysRemoved(tab)).toBe(false)
      tab.hearIndex()
      expect(saysRemoved(tab)).toBe(true)
      tab.close()
      const again = yield* openTab({ online: false })
      yield* again.opened
      yield* rest
      expect([pageOf(again), saysRemoved(again), isKept(device)]).toEqual(["Draft", true, true])
    })
  )

  // Breaks when a page that drew the Result lets the copy go although another tab has written down the removal since.
  it.live(
    "stays when another tab heard of the removal before this one drew the Result",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const frame = device.holdFrame()
      yield* openTab({ online: true })
      yield* frame.reached
      const { forgetResult } = yield* Effect.promise(() => import("../../../src/web/Offline/Handover.browser.ts"))
      yield* forgetResult({ member, importId })
      yield* frame.release
      yield* rest
      expect([isKept(device), letGoes(device), device.erased]).toEqual([true, 0, []])
    })
  )

  // Breaks when the Result drawn before the removal stays, and the next typed value deletes the draft and itself.
  it.live(
    "stays with a value typed after Resume although its Result was drawn here",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.site, { kind: "Granted", role: "viewer" })
      const tab = yield* openTab({ online: true })
      yield* until(() => O.isSome(outcomeOn(tab)))
      yield* rest
      yield* remove({ device, tab })
      yield* resume({ device, tab })
      const record = device.shared.pipe(MutableRef.get, O.getOrThrow)
      const value = SharedChoice.make({
        id: SecureRandom.uuidV4Unsafe(),
        opening: 1,
        delivery: ChoiceDelivery.cases.Unsent.make({})
      })
      lastWorker(device).tell(SharedDraft.make(Struct.assign(record, { choices: [value] })))
      yield* rest
      expect([isKept(device), letGoes(device), device.erased]).toEqual([true, 0, []])
      expect(O.map(MutableRef.get(device.shared), ({ choices }) => choices)).toEqual(O.some([value]))
    })
  )
})

describe("the file chosen after a copy went", () => {
  const nextImport = ImportId.make(SecureRandom.uuidV4Unsafe())

  /** The online Review of this browser shows the Result, so that the copy goes before this page has done its own part. */
  const readOnline = Effect.fnUntraced(function* (input: {
    readonly device: Device
    readonly tab: Tab
  }): Effect.fn.Return<void, OfflineRefusal> {
    const { device, tab } = input
    yield* until(() => O.exists(device.row(), ({ handover }) => O.isSome(handover)))
    const { noteImport } = yield* Effect.promise(() => import("../../../src/web/Offline/Handover.browser.ts"))
    yield* noteImport({ member, importId, opening: 1, resultShown: true })
    tab.hearIndex()
    yield* until(() => isGone(device) && pageOf(tab) === "File choice")
  })

  /** Chooses another file and has it shared as an import of its own, which nobody confirmed. */
  const shareNext = Effect.fnUntraced(function* (input: {
    readonly device: Device
    readonly tab: Tab
  }): Effect.fn.Return<void> {
    const { device, tab } = input
    tab.runtime.chooseFile(new File(["sku\nSHH-9574\n"], "items_clean.csv"))
    yield* until(() => pageOf(tab) === "Draft")
    yield* tab.opened
    const { source } = device.draft.pipe(MutableRef.get, O.getOrThrow)
    const sharing = Sharing.make({ state: SharingState.cases.Shared.make({ importId: nextImport }), paused: false })
    const worker = lastWorker(device)
    worker.tell(SharedDraft.make({ draftId: source.id, sharing, choices: [] }))
    yield* until(() =>
      O.exists(device.row(), ({ handover }) => O.exists(handover, (known) => known.importId === nextImport))
    )
  })
  const staysWhole = (input: { readonly device: Device; readonly tab: Tab }) => {
    const { device, tab } = input
    expect([pageOf(tab), device.draft.pipe(MutableRef.get, O.isSome), letGoes(device)]).toEqual(["Draft", true, 1])
    assertNone(outcomeOn(tab))
  }

  // Breaks when a drawing that ends after the copy went counts as the Result of the next import.
  it.live(
    "stays when the Result of the import before it is drawn late",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const frame = device.holdFrame()
      const tab = yield* openTab({ online: true })
      yield* frame.reached
      yield* reported({ device, tab })
      yield* readOnline({ device, tab })
      yield* frame.release
      yield* rest
      MutableRef.set(device.imported, O.none())
      yield* shareNext({ device, tab })
      yield* rest
      staysWhole({ device, tab })
    })
  )

  // Breaks when the answer about one import is shown as the Result of another.
  it.live(
    "stays when the import before it is answered late",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      const answer = device.holdImport()
      const tab = yield* openTab({ online: true })
      yield* answer.reached
      yield* readOnline({ device, tab })
      MutableRef.set(device.imported, O.none())
      yield* shareNext({ device, tab })
      yield* answer.release
      yield* answered({ device, after: 0 })
      staysWhole({ device, tab })
    })
  )
})

describe("a page that stops while it lets the copy go", () => {
  /** Closes the page where the test holds it, and opens the workspace again without a connection. */
  const stopAt = Effect.fnUntraced(function* (
    hold: (device: Device) => ReturnType<Device["holdRequest"]>
  ): Effect.fn.Return<{ readonly device: Device; readonly next: Tab }> {
    const device = yield* confirmed({ deliveries: [], stored: true })
    MutableRef.set(device.draws, false)
    const tab = yield* openTab({ online: true })
    yield* until(() => O.isSome(outcomeOn(tab)))
    yield* rest
    yield* tab.opened
    const gate = hold(device)
    MutableRef.set(device.draws, true)
    tab.look()
    yield* gate.reached
    tab.close()
    yield* gate.release
    yield* rest
    expect(O.map(device.row(), ({ leaving }) => leaving)).toEqual(O.some(true))
    return { device, next: yield* openTab({ online: false }) }
  })

  // Breaks when the mark alone deletes a draft the worker still has.
  it.live(
    "after the mark leaves the whole draft, which opens again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, next } = yield* stopAt((held) => held.holdRequest())
      expect([pageOf(next), isKept(device), device.erased]).toEqual(["Draft", true, []])
    })
  )

  // Breaks when the leftover file locks the page or is staged as a new draft.
  it.live(
    "after the draft went clears the file and offers another choice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, next } = yield* stopAt((held) => held.holdReply())
      yield* until(() => isGone(device) && pageOf(next) === "File choice")
      expect(device.erased).toHaveLength(1)
    })
  )

  // Breaks when a file erased before its index entry is taken for damaged storage.
  it.live(
    "after the file went forgets it once more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* confirmed({ deliveries: [], stored: true })
      MutableRef.set(device.eraseFails, true)
      const tab = yield* openTab({ online: true })
      yield* until(() => pageOf(tab) === "Storage")
      expect(O.map(device.row(), ({ leaving }) => leaving)).toEqual(O.some(true))
      tab.close()
      const next = yield* openTab({ online: false })
      yield* until(() => isGone(device) && pageOf(next) === "File choice")
      expect(device.erased).toHaveLength(2)
    })
  )
})
