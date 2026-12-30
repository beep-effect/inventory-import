/**
 * When a draft prepared offline may be sent, seen from the page: one test for each answer the server can give. The rule
 * that would hurt if wrong: a member who may no longer edit, or somebody else, never has this draft sent.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { afterEach, vi } from "vitest"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { SharingCommand } from "@inventory/catalog-local/Draft"
import { RequestId } from "@inventory/kernel/Ids"

import type { SiteAnswer } from "../support/device.ts"
import { draftOwner, openDevice, openTab } from "../support/device.ts"
import { until } from "../support/root.ts"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type Device = Effect.Success<ReturnType<typeof openDevice>>
type Tab = Effect.Success<ReturnType<typeof openTab>>

const editor = { kind: "Granted", role: "editor", sharing: true } as const
const viewer = { kind: "Granted", role: "viewer", sharing: true } as const

/** What the person has in this tab: why it is locked, or whether the draft may be edited and is paused. */
const seen = ({ runtime }: Tab) => {
  const read = runtime.View.$match({
    Opening: () => "Opening",
    Locked: ({ problem }) => problem.reason,
    Workspace: ({ access: { editable, paused }, draft }) => ({ draft: O.isSome(draft), editable, paused })
  })
  return read(runtime.localRegistry.get(runtime.view))
}
const editing = { draft: true, editable: true, paused: false }
const readOnly = { draft: true, editable: false, paused: true }

/** Whose draft each running worker was told to send. */
const senders = (device: Device) =>
  A.map(
    A.filter(device.workers, (worker) => worker.running()),
    (worker) => worker.sharesAs
  )
const saved = (device: Device) =>
  O.map(device.row(), ({ clearing, locked, paused, pending }) => ({ clearing, locked, paused, pending }))
/** What a stopped sender must leave as it was. */
const whose = (device: Device) =>
  O.map(device.row(), ({ account, file, member, paused, pending, revision }) => ({
    account,
    file,
    member,
    paused,
    pending,
    revision
  }))
const lastWorker = (device: Device) => O.getOrThrow(A.last(device.workers))

/** The page loaded again: only what the browser keeps is left. */
const reload = (tab: Tab) => Effect.andThen(Effect.sync(tab.close), openTab({ online: true }))

const checkAgain = Effect.fnUntraced(function* (tab: Tab): Effect.fn.Return<void> {
  tab.runtime.openWorkspace("Recheck")
  yield* tab.opened
})

const importId = ImportId.make(SecureRandom.uuidV4Unsafe())
/** A choice that went out once, as the device keeps it. */
const frozen = Effect.fnUntraced(function* (): Effect.fn.Return<FrozenCommand> {
  const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf([])).pipe(Effect.orDie)
  const command = MatchColumn.Command.make({ importId, columns, saw: 0, opening: 0 })
  return FrozenCommand.make({ id: RequestId.make(SecureRandom.uuidV4Unsafe()), command })
})
const sharedWith = (input: {
  readonly device: Device
  readonly paused: boolean
  readonly deliveries: ReadonlyArray<ChoiceDelivery>
}) =>
  SharedDraft.make({
    draftId: input.device.draftId,
    sharing: Sharing.make({ state: SharingState.cases.Shared.make({ importId }), paused: input.paused }),
    choices: A.map(input.deliveries, (delivery) =>
      SharedChoice.make({ id: SecureRandom.uuidV4Unsafe(), opening: 0, delivery })
    )
  })

const nobody = O.none<string>()
const dana = O.some<string>(draftOwner)

describe("a member who may edit", () => {
  // Breaks when the worker is not told whom to send for, or the recheck does not name the member of the page.
  it.live(
    "has the draft sent once the server has answered this page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      expect(seen(tab)).toEqual(editing)
      expect(senders(device)).toEqual([dana])
      expect(device.asked).toEqual([{ member: draftOwner, path: "/api/auth/offline-import" }])
    })
  )

  // Breaks when the server's setting is not asked before a member is named to the worker.
  it.live(
    "has nothing sent where the server does not offer sharing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.site, { ...editor, sharing: false })
      const tab = yield* openTab({ online: true })
      expect(seen(tab)).toEqual(editing)
      expect(senders(device)).toEqual([nobody])
    })
  )

  // Breaks when the saved grant alone starts the sender.
  it.live(
    "has nothing sent from a page opened without the server",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      expect(seen(tab)).toEqual(editing)
      expect(senders(device)).toEqual([nobody])
      expect(device.asked).toEqual([])
    })
  )
})

describe("a member who became a viewer", () => {
  // Breaks when the answer is not saved as a pause, or the pause is lost with the tab or by an editor's grant.
  it.live(
    "reads the draft, and an editor's grant alone sends nothing after a reload or in a second tab",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.site, viewer)
      const first = yield* openTab({ online: true })
      expect(seen(first)).toEqual(readOnly)
      expect(saved(device)).toEqual(O.some({ clearing: false, locked: false, paused: true, pending: 0 }))
      MutableRef.set(device.site, editor)
      const again = yield* reload(first)
      expect(seen(again)).toEqual(readOnly)
      const second = yield* openTab({ online: false })
      expect(seen(second)).toEqual(readOnly)
      expect(senders(device)).toEqual([nobody, nobody])
    })
  )

  // Breaks when Resume clears only one of the two pauses, or names nobody to the worker.
  it.live(
    "may edit again and has the draft sent once they resume as an editor",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.shared, O.some(sharedWith({ device, paused: true, deliveries: [] })))
      MutableRef.set(device.site, viewer)
      const tab = yield* openTab({ online: true })
      MutableRef.set(device.site, editor)
      tab.runtime.resumeSharing()
      yield* tab.opened
      expect(seen(tab)).toEqual(editing)
      expect(senders(device)).toEqual([dana])
      expect(device.commands).toContainEqual(SharingCommand.cases.Resume.make({ id: device.draftId }))
      expect(O.map(saved(device), ({ paused }) => paused)).toEqual(O.some(false))
      const again = yield* reload(tab)
      expect(seen(again)).toEqual(editing)
    })
  )

  // Breaks when the press on Resume counts for more than the server's answer.
  it.live(
    "stays paused when they resume and are still a viewer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.site, viewer)
      const tab = yield* openTab({ online: true })
      tab.runtime.resumeSharing()
      yield* tab.opened
      expect(seen(tab)).toEqual(readOnly)
      expect(senders(device)).toEqual([nobody])
      expect(O.map(saved(device), ({ paused }) => paused)).toEqual(O.some(true))
    })
  )

  // Breaks when the pause holds a draft that cannot be sent, or is forgotten while sharing is not offered.
  it.live(
    "may edit again at once where sharing is not offered, and is asked once it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      MutableRef.set(device.site, { ...viewer, sharing: false })
      yield* checkAgain(tab)
      expect(seen(tab)).toMatchObject({ editable: false })
      MutableRef.set(device.site, { ...editor, sharing: false })
      yield* checkAgain(tab)
      expect(seen(tab)).toMatchObject({ editable: true })
      expect(senders(device)).toEqual([nobody])
      MutableRef.set(device.site, editor)
      yield* checkAgain(tab)
      expect(seen(tab)).toEqual(readOnly)
      expect(senders(device)).toEqual([nobody])
    })
  )

  // Breaks when the pause that the worker saved on a refused request is not kept by the page too.
  it.live(
    "is paused by a refused request before any recheck",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      lastWorker(device).tell(sharedWith({ device, paused: true, deliveries: [] }))
      yield* until(() => O.exists(device.row(), ({ paused }) => paused))
      expect(seen(tab)).toEqual(readOnly)
      const writes = yield* lastWorker(device).mayWrite
      expect(writes).toBe(false)
    })
  )
})

describe("a check that names nobody who may send", () => {
  const unanswered: ReadonlyArray<SiteAnswer> = [{ kind: "NoAnswer" }, { kind: "SessionExpired" }]
  const others: ReadonlyArray<SiteAnswer> = [{ kind: "AnotherMember" }, { kind: "AnotherAccount" }]

  // Breaks when a failed check leaves a sender running, drops the draft, or counts as a pause.
  it.live.each([...unanswered, ...others])(
    "$kind: stops the sender and keeps the draft under its own member",
    Effect.fnUntraced(function* (answer): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      const sent = yield* frozen()
      const uncertain = ChoiceDelivery.cases.Sent.make({ sent })
      lastWorker(device).tell(sharedWith({ device, paused: false, deliveries: [uncertain] }))
      yield* until(() => O.exists(device.row(), ({ pending }) => pending === 1))
      const kept = whose(device)
      MutableRef.set(device.site, answer)
      yield* checkAgain(tab)
      expect(["Locked", "Offline", "Changed"]).toContain(seen(tab))
      expect(senders(device)).toEqual([])
      expect(whose(device)).toEqual(kept)
      expect(device.deleted).toEqual([])
      MutableRef.set(device.site, editor)
      yield* checkAgain(tab)
      expect(seen(tab)).toEqual(editing)
      expect(senders(device)).toEqual([dana])
    })
  )
})

describe("a sender in another tab", () => {
  // Breaks when a recheck keeps the old grant, under which the older tab's sender would go on.
  it.live(
    "may not write once this tab has checked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      yield* openTab({ online: true })
      const older = lastWorker(device)
      const before = yield* older.mayWrite
      yield* openTab({ online: true })
      const after = yield* older.mayWrite
      expect([before, after]).toEqual([true, false])
    })
  )

  // Breaks when a removal clears the draft without the other tab's sender, or leaves the records of the delivery.
  it.live(
    "stops for good when the membership was removed, and the draft goes with its delivery",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      const second = yield* openTab({ online: false })
      const older = lastWorker(device)
      MutableRef.set(device.site, { kind: "Removed" })
      yield* checkAgain(tab)
      expect(seen(tab)).toBe("Removed")
      expect(device.row()).toEqual(O.none())
      expect(device.deleted).toEqual(["/pglite/private-csv-" + device.scope])
      const writes = yield* older.mayWrite
      expect(writes).toBe(false)
      second.hearIndex()
      expect(seen(second)).toBe("Changed")
      expect(senders(device)).toEqual([])
    })
  )
})

// Breaks when a settled choice still counts as pending, or an uncertain one does not.
it.live(
  "counts only the choices that are not settled as pending",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const device = yield* openDevice()
    yield* openTab({ online: true })
    const sent = yield* frozen()
    const deliveries = [
      ChoiceDelivery.cases.Accepted.make({ sent, change: 1 }),
      ChoiceDelivery.cases.Sent.make({ sent }),
      ChoiceDelivery.cases.Unsent.make({})
    ]
    lastWorker(device).tell(sharedWith({ device, paused: false, deliveries }))
    yield* until(() => O.exists(device.row(), ({ pending }) => pending === 2))
    expect(O.map(saved(device), ({ pending }) => pending)).toEqual(O.some(2))
  })
)
