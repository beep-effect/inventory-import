/**
 * What the offline workspace and the online Review tell each other about one shared draft, through the browser's index.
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

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { ChoiceHold, HoldReason } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { SharingCommand } from "@inventory/catalog-local/Draft"
import { MemberKey } from "@inventory/kernel/Member"

import type { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { closeTabs, draftOwner as member, openDevice, openTab, typed } from "../support/device.ts"
import { frozen, sharedImport as importId } from "../support/offlineDraft.ts"
import { settle, until } from "../support/root.ts"

afterEach(() => {
  closeTabs()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type Device = Effect.Success<ReturnType<typeof openDevice>>

const sharedWith = ({
  device,
  deliveries
}: {
  readonly device: Device
  readonly deliveries: ReadonlyArray<ChoiceDelivery>
}) =>
  SharedDraft.make({
    draftId: device.draftId,
    sharing: Sharing.make({ state: SharingState.cases.Shared.make({ importId }), paused: false }),
    choices: A.map(deliveries, (delivery) =>
      SharedChoice.make({ id: SecureRandom.uuidV4Unsafe(), opening: 0, delivery })
    )
  })
const unsent = ChoiceDelivery.cases.Unsent.make({})
const cancelled = ChoiceDelivery.cases.Cancelled.make({})
const tooLate = ChoiceDelivery.cases.Dropped.make({ recorded: O.none() })
const known = (device: Device) => O.flatMap(device.row(), ({ handover }) => handover)

/** A browser whose draft is shared, with these choices, and its offline page open. */
const sharing = Effect.fnUntraced(function* (deliveries: ReadonlyArray<ChoiceDelivery>): Effect.fn.Return<{
  readonly device: Device
  readonly tab: Effect.Success<ReturnType<typeof openTab>>
  readonly told: SharedDraft
  /** The online page in another tab, whose code is loaded on this browser too. */
  readonly online: typeof import("../../../src/web/Offline/Handover.browser.ts")
}> {
  const device = yield* openDevice()
  const tab = yield* openTab({ online: true })
  const told = sharedWith({ device, deliveries })
  O.map(A.last(device.workers), (worker) => worker.tell(told))
  yield* until(() => O.isSome(known(device)))
  const online = yield* Effect.promise(() => import("../../../src/web/Offline/Handover.browser.ts"))
  return { device, online, tab, told }
})
const openings = (device: Device) =>
  A.map(A.filter(device.commands, SharingCommand.guards.Opened), ({ opening }) => opening)

describe("the online Review on the device that has the draft", () => {
  // Breaks when the page does not write down which import its draft became, or how many choices it lacks.
  it.live(
    "learns how many offline choices the import lacks, for this member and this import only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const { online } = yield* sharing([unsent, tooLate, cancelled])
      const other = ImportId.make(SecureRandom.uuidV4Unsafe())
      const own = yield* online.deviceDraft({ member, importId })
      const ofAnother = yield* online.deviceDraft({ member: MemberKey.make("mem_other/org_prairie"), importId })
      const elsewhere = yield* online.deviceDraft({ member, importId: other })
      expect(own).toEqual(O.some({ importId, left: 1, omitted: 2, offered: true }))
      expect([ofAnother, elsewhere]).toEqual([O.none(), O.none()])
    })
  )

  // Breaks when a press whose answer never came is not counted: Import would go ahead without the saved choice.
  it.live(
    "counts a press that has no answer yet as one choice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const { device, online, tab } = yield* sharing([])
      yield* tab.opened
      const reply = device.holdRequest()
      tab.runtime.send(typed(device))
      yield* reply.reached
      expect(O.map(device.row(), Struct.pick(["pending", "pressing"]))).toEqual(O.some({ pending: 0, pressing: true }))
      const found = yield* online.deviceDraft({ member, importId })
      expect(O.map(found, Struct.pick(["left", "omitted"]))).toEqual(O.some({ left: 1, omitted: 1 }))
    })
  )

  // Breaks when Import waits for a choice that nothing can send any more, or the page keeps quiet about it.
  it.live(
    "holds nothing back once sharing is off again, and still counts the held and the sent choice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const why = HoldReason.cases.CellChanged.make({ mine: "8", reads: O.some("9"), by: O.none() })
      const held = ChoiceDelivery.cases.Unsent.make({ held: O.some(ChoiceHold.make({ shown: O.none(), why })) })
      const sent = ChoiceDelivery.cases.Sent.make({ sent: yield* frozen() })
      const { device, online, tab } = yield* sharing([held, sent])
      const waits = yield* online.deviceDraft({ member, importId })
      expect(O.map(waits, Struct.pick(["left", "omitted"]))).toEqual(O.some({ left: 2, omitted: 2 }))
      MutableRef.set(device.site, { kind: "Granted", role: "editor", sharing: false })
      tab.runtime.openWorkspace("Recheck")
      yield* tab.opened
      yield* Effect.replicateEffect(settle, 20, { discard: true })
      const found = yield* online.deviceDraft({ member, importId })
      expect(O.map(found, Struct.pick(["left", "omitted"]))).toEqual(O.some({ left: 0, omitted: 2 }))
      yield* online.noteImport({ member, importId, opening: 1, resultShown: false })
      const noted = yield* online.deviceDraft({ member, importId })
      expect(noted).toEqual(found)
      MutableRef.set(device.site, { kind: "Granted", role: "editor", sharing: true })
      tab.runtime.openWorkspace("Recheck")
      yield* tab.opened
      yield* Effect.replicateEffect(settle, 20, { discard: true })
      const again = yield* online.deviceDraft({ member, importId })
      expect(again).toEqual(waits)
    })
  )

  // Breaks when an online tab that still shows the old Result, or a report of the worker, undoes a removal.
  it.live(
    "cannot take back that the import was removed, which only a later read of the offline page does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const { device, online, told } = yield* sharing([])
      const marks = () => O.map(known(device), Struct.pick(["removed", "resultRead"]))
      const shown = online.noteImport({ member, importId, opening: 1, resultShown: true })
      yield* shown
      expect(marks()).toEqual(O.some({ removed: false, resultRead: true }))
      yield* online.forgetResult({ member, importId })
      yield* shown
      expect(marks()).toEqual(O.some({ removed: true, resultRead: false }))
      O.map(A.last(device.workers), (worker) =>
        worker.tell(
          SharedDraft.make(Struct.assign(told, { choices: sharedWith({ device, deliveries: [tooLate] }).choices }))
        )
      )
      yield* until(() => O.exists(known(device), ({ omitted }) => omitted === 1))
      expect(marks()).toEqual(O.some({ removed: true, resultRead: false }))
      yield* online.noteFound({ member, importId, opening: 1, isCurrent: () => true })
      expect(marks()).toEqual(O.some({ removed: false, resultRead: false }))
    })
  )

  // Breaks when a Result counts as read while the offline page still has a choice to name.
  it.live(
    "says that the Result was read only once no choice is missing from it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const { device, online, told } = yield* sharing([tooLate])
      yield* online.noteImport({ member, importId, opening: 1, resultShown: true })
      expect(O.map(known(device), Struct.pick(["opening", "resultRead"]))).toEqual(
        O.some({ opening: 1, resultRead: false })
      )
      O.map(A.last(device.workers), (worker) => worker.tell(SharedDraft.make(Struct.assign(told, { choices: [] }))))
      yield* until(() => O.exists(known(device), ({ omitted }) => omitted === 0))
      yield* online.noteImport({ member, importId, opening: 1, resultShown: true })
      expect(O.map(known(device), Struct.pick(["opening", "resultRead"]))).toEqual(
        O.some({ opening: 1, resultRead: true })
      )
    })
  )

  // Breaks when a recheck or a report of the worker forgets what the online Review wrote.
  it.live(
    "is still known to have read the import after a new check, and an older read changes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const { device, online, tab } = yield* sharing([])
      yield* online.noteImport({ member, importId, opening: 2, resultShown: true })
      yield* online.noteImport({ member, importId, opening: 1, resultShown: false })
      // A viewer's copy stays, so what the index holds of the import can still be read.
      MutableRef.set(device.site, { kind: "Granted", role: "viewer", sharing: true })
      tab.runtime.openWorkspace("Recheck")
      yield* tab.opened
      expect(O.map(known(device), Struct.pick(["opening", "resultRead"]))).toEqual(
        O.some({ opening: 2, resultRead: true })
      )
    })
  )

  // Breaks when the answer of a check is saved over what the online Review wrote while the server was asked.
  it.live(
    "is still known to have read the import when it read it during a check",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const { device, online, tab } = yield* sharing([])
      const answer = device.holdAnswer()
      tab.runtime.openWorkspace("Recheck")
      yield* answer.reached
      yield* online.noteImport({ member, importId, opening: 3, resultShown: false })
      yield* answer.release
      yield* tab.opened
      expect(O.map(known(device), ({ opening }) => opening)).toEqual(O.some(3))
    })
  )
})

describe("a confirm the online Review read", () => {
  // Breaks when the page waits for the choice to settle, or never tells the worker of the opening.
  it.live(
    "is reported to the worker at once, also while a choice waits, and only once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const { device, online, tab } = yield* sharing([unsent])
      yield* online.noteImport({ member, importId, opening: 1, resultShown: false })
      expect(openings(device)).toEqual([])
      tab.hearIndex()
      yield* until(() => A.isReadonlyArrayNonEmpty(openings(device)))
      yield* tab.opened
      tab.hearIndex()
      yield* tab.opened
      expect(openings(device)).toEqual([1])
    })
  )

  // Breaks when only another tab's write is heard, and not what the index held before this page was opened.
  it.live(
    "is reported by a page opened afterwards without a connection",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const { device, online, tab } = yield* sharing([])
      yield* online.noteImport({ member, importId, opening: 1, resultShown: false })
      tab.close()
      yield* openTab({ online: false })
      yield* until(() => A.isReadonlyArrayNonEmpty(openings(device)))
      expect(openings(device)).toEqual([1])
    })
  )
})
