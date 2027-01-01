/**
 * When a draft prepared offline may be sent, seen from the page: one test for each answer the server can give. The rule
 * that would hurt if wrong: a member who may no longer edit, or somebody else, never has this draft sent.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { afterEach, vi } from "vitest"

import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { Command, SharingCommand } from "@inventory/catalog-local/Draft"

import { privateProgress } from "../../../src/web/Offline/Cleanup.browser.ts"
import { howToShare, staysHere } from "../../../src/web/Offline/SharedWords.data.ts"
import { sharingSentence } from "../../../src/web/Offline/SharedWords.rules.ts"
import { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import { confirmedImport } from "../support/confirmedImport.ts"
import type { SiteAnswer } from "../support/device.ts"
import {
  answered,
  closeTabs,
  draftAccount,
  draftOwner,
  openDevice,
  openTab,
  readsOf,
  typed
} from "../support/device.ts"
import { frozen, sharedImport as importId } from "../support/offlineDraft.ts"
import { settle, until } from "../support/root.ts"

afterEach(() => {
  closeTabs()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type Device = Effect.Success<ReturnType<typeof openDevice>>
type Tab = Effect.Success<ReturnType<typeof openTab>>

const editor = { kind: "Granted", role: "editor" } as const
const viewer = { kind: "Granted", role: "viewer" } as const
/** The site offers offline import no more, and this browser was prepared before. */
const switchedOff = { kind: "Granted", role: "editor", noNewFiles: true } as const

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

const choose = Effect.fnUntraced(function* (tab: Tab): Effect.fn.Return<void> {
  tab.runtime.chooseFile(new File(["sku\nSHH-9574\n"], "items_clean.csv"))
  yield* until(() => Eq.equals(seen(tab), editing))
})

/** What the page says of where the draft is. */
const statusOf = ({ runtime }: Tab) =>
  O.map(O.liftPredicate(runtime.localRegistry.get(runtime.view), runtime.View.$is("Workspace")), ({ access }) =>
    sharingSentence({
      access: runtime.localRegistry.get(runtime.ownerAccess),
      noNewFiles: access.noNewFiles,
      paused: access.paused,
      sending: runtime.localRegistry.get(runtime.sending),
      state: SharingState.cases.Private.make({}),
      told: runtime.localRegistry.get(runtime.sharingTold)
    })
  ).pipe(O.getOrThrow)

const checkAgain = Effect.fnUntraced(function* (tab: Tab): Effect.fn.Return<void> {
  tab.runtime.openWorkspace("Recheck")
  yield* tab.opened
})

/** Asks the server again, and holds the answer it has given. */
const checkSlowly = Effect.fnUntraced(function* (input: {
  readonly device: Device
  readonly tab: Tab
}): Effect.fn.Return<ReturnType<Device["holdAnswer"]>> {
  const answer = input.device.holdAnswer()
  input.tab.runtime.openWorkspace("Recheck")
  yield* answer.reached
  return answer
})
const isPaused = (device: Device) => O.exists(device.row(), ({ paused }) => paused)

/** A choice that went out once, as the device keeps it. */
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

describe("the share nobody presses", () => {
  const shares = (device: Device) => A.filter(device.commands, SharingCommand.guards.Share)

  // Breaks when the person has to press Share, or when each read or check asks for it again after it was saved.
  it.live(
    "is asked for once, when the server has answered this page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      yield* until(() => A.isReadonlyArrayNonEmpty(shares(device)))
      yield* until(() => seen(tab) !== "Opening")
      expect(shares(device)).toEqual([SharingCommand.cases.Share.make({ id: device.draftId })])
      MutableRef.set(device.shared, O.some(sharedWith({ device, paused: false, deliveries: [] })))
      yield* checkAgain(tab)
      expect(shares(device)).toHaveLength(1)
    })
  )

  // Breaks when a page shares without an answer from the server, or for a viewer.
  it.live.each([
    { why: "the page was opened without the server", online: false, site: editor },
    { why: "the member is a viewer", online: true, site: viewer }
  ])(
    "is not asked for when $why",
    Effect.fnUntraced(function* ({ online, site }): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.site, site)
      const tab = yield* openTab({ online })
      expect(tab.runtime.localRegistry.get(tab.runtime.sending)).toBe(false)
      expect(shares(device)).toEqual([])
    })
  )

  // Breaks when a file that the record does not name as one to share is shared by itself, or is said to be.
  it.live(
    "is not asked for a file that was not chosen as one to share",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      yield* device.amend((row) => Prepared.make(Struct.assign(row, { sharingTold: false })))
      const tab = yield* openTab({ online: true })
      expect(tab.runtime.localRegistry.get(tab.runtime.sending)).toBe(true)
      expect([seen(tab), shares(device)]).toEqual([editing, []])
      expect(statusOf(tab)).toBe(`${staysHere}${howToShare}`)
      const again = yield* reload(tab)
      expect([seen(again), shares(device)]).toEqual([editing, []])
    })
  )

  // Breaks when the choice of a file under the words that it will be shared does not count.
  it.live(
    "is asked for a file chosen offline, once the page is connected",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice({ empty: true })
      const tab = yield* openTab({ online: false })
      yield* choose(tab)
      expect(shares(device)).toEqual([])
      yield* reload(tab)
      yield* until(() => A.isReadonlyArrayNonEmpty(shares(device)))
      expect(shares(device)).toHaveLength(1)
    })
  )

  // Breaks when the page goes on saying that something is sent after the connection is gone.
  it.live(
    "is said to be on its way only while the browser is connected",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* openDevice()
      const tab = yield* openTab({ online: true })
      expect(tab.runtime.localRegistry.get(tab.runtime.sending)).toBe(true)
      tab.disconnect()
      expect(tab.runtime.localRegistry.get(tab.runtime.sending)).toBe(false)
    })
  )
})

// A browser can say that it has no network while the site answers it, and then it never tells that a network came back.
describe("a check that the server answered while the browser says it is offline", () => {
  const isSending = ({ runtime }: Tab) => runtime.localRegistry.get(runtime.sending)
  const waits = (row: Prepared) => Prepared.make(Struct.assign(row, { paused: true }))

  // Breaks when the page asks the browser for its network after the server has answered it.
  it.live.each<{
    readonly press: string
    readonly before: (row: Prepared) => Prepared
    readonly act: (tab: Tab) => void
  }>([
    { press: "Check access online", before: (row) => row, act: ({ runtime }) => runtime.openWorkspace("Recheck") },
    { press: "Resume", before: waits, act: ({ runtime }) => runtime.resumeSharing() }
  ])(
    "shares the draft after $press",
    Effect.fnUntraced(function* ({ act, before }): Effect.fn.Return<void> {
      const device = yield* openDevice()
      yield* device.amend(before)
      const tab = yield* openTab({ online: false })
      expect(isSending(tab)).toBe(false)
      act(tab)
      yield* tab.opened
      expect(seen(tab)).toEqual(editing)
      expect(isSending(tab)).toBe(true)
      yield* until(() => A.some(device.commands, SharingCommand.guards.Share))
    })
  )

  // Breaks when such a page shares the draft and never shows what became of it.
  it.live(
    "reads the Result of the shared import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.shared, O.some(sharedWith({ device, paused: false, deliveries: [] })))
      MutableRef.set(device.imported, O.some(confirmedImport({ stored: true, status: "Imported" })))
      const tab = yield* openTab({ online: false })
      expect(readsOf(device)).toBe(0)
      yield* checkAgain(tab)
      yield* answered({ device, after: 0 })
      const found = yield* Effect.fromOption(tab.runtime.localRegistry.get(tab.runtime.outcome)).pipe(Effect.orDie)
      expect(found.view.status).toBe("Imported")
    })
  )

  // Breaks when an answer from before the connection went is taken for one that still holds.
  it.live.each<{ readonly moment: string; readonly hold: (device: Device) => ReturnType<Device["holdAnswer"]> }>([
    { moment: "the server was asked", hold: ({ holdAnswer }) => holdAnswer() },
    { moment: "the storage was proved", hold: ({ holdProof }) => holdProof() },
    { moment: "the draft was read", hold: ({ holdReply }) => holdReply() }
  ])(
    "counts as offline where the connection went while $moment",
    Effect.fnUntraced(function* ({ hold }): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.shared, O.some(sharedWith({ device, paused: false, deliveries: [] })))
      const tab = yield* openTab({ online: false })
      const gate = hold(device)
      tab.runtime.openWorkspace("Recheck")
      yield* gate.reached
      tab.disconnect()
      yield* gate.release
      yield* tab.opened
      yield* settle
      expect(seen(tab)).toEqual(editing)
      expect(isSending(tab)).toBe(false)
      expect(readsOf(device)).toBe(0)
    })
  )
})

describe("a browser prepared before the site stopped offering offline import", () => {
  const chosen = (device: Device) => A.filter(device.commands, Command.guards.Stage)
  const choice = () => new File(["sku\nSHH-9574\n"], "items_clean.csv")

  // Breaks when the page only hides the file box: a file dropped or chosen in a tab that has not drawn yet is taken.
  it.live(
    "takes no new file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice({ empty: true })
      MutableRef.set(device.site, switchedOff)
      const tab = yield* openTab({ online: true })
      tab.runtime.chooseFile(choice())
      yield* tab.opened
      expect(chosen(device)).toEqual([])
      MutableRef.set(device.site, editor)
      yield* checkAgain(tab)
      yield* choose(tab)
      expect(chosen(device)).toHaveLength(1)
    })
  )

  // Breaks when the page that is left sends the person to a preparation which the site refuses.
  it.live(
    "promises no new preparation once its offline access was turned off",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice({ empty: true })
      MutableRef.set(device.site, switchedOff)
      const tab = yield* openTab({ online: true })
      tab.runtime.forgetWorkspace()
      const { View, localRegistry, view } = tab.runtime
      const says = () =>
        View.$match(localRegistry.get(view), {
          Opening: () => "",
          Workspace: () => "",
          Locked: ({ problem }) => OfflineRefusal.explain(problem)
        })
      yield* until(() => Str.isNonEmpty(says()))
      expect(says()).toBe("This browser is not prepared for offline import. The Prepare page says whether it can be.")
      assertNone(device.row())
    })
  )

  // Breaks when the switch strands the draft: it can no longer be edited, or nobody sends it.
  it.live(
    "goes on with the file it holds, and sends it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.site, switchedOff)
      const tab = yield* openTab({ online: true })
      expect(seen(tab)).toEqual(editing)
      expect(senders(device)).toEqual([dana])
      tab.runtime.send(typed(device))
      yield* tab.opened
      expect(A.some(device.commands, Command.guards.Continue)).toBe(true)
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
      const database = "/pglite/private-csv-" + device.scope
      expect(device.deleted).toEqual([database, database + "-reserve"])
      const writes = yield* older.mayWrite
      expect(writes).toBe(false)
      second.hearIndex()
      expect(seen(second)).toBe("Changed")
      expect(senders(device)).toEqual([])
    })
  )
})

describe("a viewer's answer that comes after another tab has checked again", () => {
  // Breaks when the late answer is dropped whole, so that the other tab goes on sending for a viewer.
  it.live(
    "still pauses the draft for every tab, and the late tab shows nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const late = yield* openTab({ online: true })
      const other = yield* openTab({ online: false })
      MutableRef.set(device.site, viewer)
      const answer = yield* checkSlowly({ device, tab: late })
      MutableRef.set(device.site, editor)
      yield* checkAgain(other)
      expect(seen(other)).toEqual(editing)
      yield* answer.release
      yield* late.opened
      expect(seen(late)).toBe("Renewed")
      expect(saved(device)).toEqual(O.some({ clearing: false, locked: false, paused: true, pending: 0 }))
      const writes = yield* lastWorker(device).mayWrite
      expect(writes).toBe(false)
      other.hearIndex()
      expect(seen(other)).toEqual(readOnly)
    })
  )

  // Breaks when the other tab saves its own answer over the pause that was added while it waited.
  it.live(
    "is not lost when the other tab still waits for its own answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const late = yield* openTab({ online: true })
      const other = yield* openTab({ online: false })
      MutableRef.set(device.site, viewer)
      const answer = yield* checkSlowly({ device, tab: late })
      MutableRef.set(device.site, editor)
      const otherAnswer = yield* checkSlowly({ device, tab: other })
      yield* answer.release
      yield* late.opened
      yield* otherAnswer.release
      yield* other.opened
      expect(seen(other)).toEqual(readOnly)
      expect(senders(device)).toEqual([nobody])
    })
  )

  // Breaks when the other tab unlocks the row it had in hand, not the stored one, after its storage check.
  it.live(
    "is not lost when the other tab still checks the storage",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const late = yield* openTab({ online: true })
      const other = yield* openTab({ online: false })
      MutableRef.set(device.site, viewer)
      const answer = yield* checkSlowly({ device, tab: late })
      MutableRef.set(device.site, editor)
      const storage = device.holdProof()
      const otherAnswer = yield* checkSlowly({ device, tab: other })
      yield* otherAnswer.release
      yield* storage.reached
      yield* answer.release
      yield* late.opened
      expect(isPaused(device)).toBe(true)
      yield* storage.release
      yield* other.opened
      expect(seen(other)).toEqual(readOnly)
      expect(senders(device)).toEqual([nobody])
    })
  )

  // Breaks when the late answer pauses a draft the person resumed after it was given.
  it.live(
    "leaves a pause ended that the person ended in the other tab meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.site, viewer)
      const late = yield* openTab({ online: true })
      const other = yield* openTab({ online: false })
      const answer = yield* checkSlowly({ device, tab: late })
      MutableRef.set(device.site, editor)
      other.runtime.resumeSharing()
      yield* other.opened
      yield* answer.release
      yield* late.opened
      expect(seen(late)).toBe("Renewed")
      expect(isPaused(device)).toBe(false)
      other.hearIndex()
      expect(seen(other)).toEqual(editing)
      expect(senders(device)).toEqual([dana])
    })
  )
})

/** A viewer's answer held in one tab, while another one was granted an editor's. */
const heldViewer = Effect.fnUntraced(function* (device: Device): Effect.fn.Return<{
  readonly late: Tab
  readonly other: Tab
  readonly answer: ReturnType<Device["holdAnswer"]>
}> {
  const late = yield* openTab({ online: true })
  const other = yield* openTab({ online: false })
  MutableRef.set(device.site, viewer)
  const answer = yield* checkSlowly({ device, tab: late })
  MutableRef.set(device.site, editor)
  return { late, other, answer }
})

describe("a late pause that comes while the other tab is busy", () => {
  // Breaks when a pause heard before the draft is on screen is forgotten.
  it.live(
    "shows in a tab that is still opening its worker",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const { answer, late, other } = yield* heldViewer(device)
      const reply = device.holdReply()
      other.runtime.openWorkspace("Recheck")
      yield* reply.reached
      yield* answer.release
      yield* late.opened
      expect(isPaused(device)).toBe(true)
      other.hearIndex()
      yield* reply.release
      yield* other.opened
      expect(seen(other)).toEqual(readOnly)
    })
  )

  // Breaks when the end of a press draws with the access the press began with.
  it.live(
    "still shows when a press ends that was under way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const { answer, late, other } = yield* heldViewer(device)
      yield* checkAgain(other)
      const reply = device.holdReply()
      other.runtime.send(typed(device))
      yield* reply.reached
      yield* answer.release
      yield* late.opened
      other.hearIndex()
      yield* reply.release
      yield* other.opened
      expect(seen(other)).toEqual(readOnly)
      // The person's own Resume gives a new grant, and nothing of the old one is remembered.
      other.runtime.resumeSharing()
      yield* other.opened
      expect(seen(other)).toEqual(editing)
    })
  )
})

describe("a press that could not be saved", () => {
  const retry = ({ runtime }: Tab) =>
    O.some(runtime.localRegistry.get(runtime.view)).pipe(
      O.filter(runtime.View.$is("Workspace")),
      O.flatMap((state) => state.retry)
    )
  const notSaved = Effect.fnUntraced(function* (input: {
    readonly device: Device
    readonly tab: Tab
  }): Effect.fn.Return<void> {
    const { device, tab } = input
    const press = typed(device)
    device.hasRoom(false)
    tab.runtime.send(press)
    yield* tab.opened
    device.hasRoom(true)
    assertSome(retry(tab), press)
  })

  // Breaks when "Reopen last save" starts the worker without a member although this page was checked, or asks once more.
  it.live(
    "leaves the draft sent on after the last save is reopened, without another check",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      yield* notSaved({ device, tab })
      tab.runtime.openWorkspace("Local")
      yield* tab.opened
      expect(seen(tab)).toEqual(editing)
      assertNone(retry(tab))
      expect(senders(device)).toEqual([dana])
      expect(device.asked).toHaveLength(1)
    })
  )

  // Breaks when the reopened page goes on sending and never reads the import again: its Result would not be shown.
  it.live(
    "still reads the Result of the shared import after the last save is reopened",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      MutableRef.set(device.shared, O.some(sharedWith({ device, paused: false, deliveries: [] })))
      MutableRef.set(device.draws, false)
      const tab = yield* openTab({ online: true })
      yield* notSaved({ device, tab })
      tab.runtime.openWorkspace("Local")
      yield* tab.opened
      yield* answered({ device, after: 0 })
      MutableRef.set(device.imported, O.some(confirmedImport({ stored: true, status: "Imported" })))
      const outcome = () => tab.runtime.localRegistry.get(tab.runtime.outcome)
      tab.look()
      yield* until(() => O.isSome(outcome()))
      const found = outcome()
      expect(O.map(found, ({ result }) => result.importedBy)).toEqual(O.some("Lee Marsh"))
    })
  )

  // Breaks when the reopened page says that its work is on its way although the network is gone since the check.
  it.live(
    "says that nothing is on its way after the last save is reopened without a network",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      yield* notSaved({ device, tab })
      tab.disconnect()
      tab.runtime.openWorkspace("Local")
      yield* tab.opened
      expect(seen(tab)).toEqual(editing)
      expect(tab.runtime.localRegistry.get(tab.runtime.sending)).toBe(false)
    })
  )

  // Breaks when reopening the last save counts as a check.
  it.live(
    "sends nothing after the last save is reopened in a page that was never checked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: false })
      yield* notSaved({ device, tab })
      tab.runtime.openWorkspace("Local")
      yield* tab.opened
      expect(seen(tab)).toEqual(editing)
      expect(senders(device)).toEqual([nobody])
      expect(device.asked).toEqual([])
    })
  )

  // Breaks when a check outlives the opening of the page it was made in.
  it.live(
    "sends nothing from a page the person came back to without the server",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      tab.close()
      tab.comeBack({ online: false })
      yield* tab.opened
      expect(seen(tab)).toEqual(editing)
      expect(senders(device)).toEqual([nobody])
      expect(device.asked).toHaveLength(1)
    })
  )

  // Breaks when the reason of an earlier press stays beside one that failed.
  it.live(
    "does not show why the press before it changed nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      const why = () => tab.runtime.localRegistry.get(tab.runtime.kept)
      MutableRef.set(device.kept, O.some("AlreadyShared"))
      tab.runtime.send(typed(device))
      yield* tab.opened
      expect(why()).toEqual(O.some("AlreadyShared"))
      yield* notSaved({ device, tab })
      expect(why()).toEqual(O.none())
    })
  )
})

describe("signing out", () => {
  const lost = privateProgress(draftAccount).pipe(Effect.orDie)

  // Breaks when a file the server has still counts, or one that is only on its way does not.
  it.live(
    "counts the file until the server has it, also after another check",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      const before = yield* lost
      expect(before).toEqual({ files: 1, decisions: 0 })
      const unsent = ChoiceDelivery.cases.Unsent.make({})
      const choices = [SharedChoice.make({ id: SecureRandom.uuidV4Unsafe(), opening: 0, delivery: unsent })]
      const key = UploadKey.make(SecureRandom.uuidV4Unsafe())
      const state = SharingState.cases.Uploading.make({ key, uploadId: O.some(importId) })
      const sharing = Sharing.make({ state, paused: false })
      lastWorker(device).tell(SharedDraft.make({ draftId: device.draftId, sharing, choices }))
      yield* until(() => O.exists(device.row(), ({ pending }) => pending === 1))
      const underWay = yield* lost
      expect(underWay).toEqual({ files: 1, decisions: 1 })
      lastWorker(device).tell(sharedWith({ device, paused: false, deliveries: [] }))
      yield* until(() => O.exists(device.row(), ({ pending }) => pending === 0))
      const settled = yield* lost
      expect(settled).toEqual({ files: 0, decisions: 0 })
      yield* checkAgain(tab)
      const later = yield* lost
      expect(later).toEqual({ files: 0, decisions: 0 })
    })
  )

  const sharedDevice = Effect.fnUntraced(function* (): Effect.fn.Return<{
    readonly device: Device
    readonly tab: Tab
  }> {
    const device = yield* openDevice()
    MutableRef.set(device.shared, O.some(sharedWith({ device, paused: false, deliveries: [] })))
    const tab = yield* openTab({ online: true })
    yield* until(() => O.exists(device.row(), ({ sharedFile }) => O.isSome(sharedFile)))
    return { device, tab }
  })

  // Breaks when the file is not counted before a press goes out: its choice is then erased without a question.
  it.live(
    "asks when the reply to a saved press was lost and the next check has no answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* sharedDevice()
      const before = yield* lost
      expect(before).toEqual({ files: 0, decisions: 0 })
      const reply = device.holdReply()
      tab.runtime.send(typed(device))
      yield* reply.reached
      MutableRef.set(device.site, { kind: "NoAnswer" })
      yield* checkAgain(tab)
      yield* reply.release
      expect(["Locked", "Offline"]).toContain(seen(tab))
      const after = yield* lost
      expect(after).toEqual({ files: 1, decisions: 0 })
    })
  )

  // Breaks when the file still counts as uploaded after its import is gone: signing out then erases the only copy.
  it.live(
    "asks once the server said that the import was removed, and no longer after it was found again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* sharedDevice()
      const before = yield* lost
      expect(before).toEqual({ files: 0, decisions: 0 })
      const isRemoved = () => O.exists(device.row(), ({ handover }) => O.exists(handover, ({ removed }) => removed))
      yield* answered({ device, after: 0 })
      MutableRef.set(device.removed, true)
      tab.look()
      yield* until(isRemoved)
      const removed = yield* lost
      expect(removed).toEqual({ files: 1, decisions: 0 })
      // A report of the worker says again that the server has the file.
      lastWorker(device).tell(sharedWith({ device, paused: false, deliveries: [] }))
      yield* Effect.replicateEffect(settle, 20, { discard: true })
      const reported = yield* lost
      expect(reported).toEqual({ files: 1, decisions: 0 })
      MutableRef.set(device.removed, false)
      MutableRef.set(device.imported, O.some(confirmedImport({ stored: false, status: "Imported" })))
      tab.look()
      yield* until(() => !isRemoved())
      // The page tells the worker how often the import was confirmed, and the file counts until that press has ended.
      yield* Effect.replicateEffect(settle, 20, { discard: true })
      yield* until(() => O.exists(device.row(), ({ pressing }) => !pressing))
      const found = yield* lost
      expect(found).toEqual({ files: 0, decisions: 0 })
    })
  )

  // Breaks when a report from before the press says again that the server has everything, or when none does after it.
  it.live(
    "counts the file until a press has ended, whatever the sender reports meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* sharedDevice()
      const reply = device.holdReply()
      tab.runtime.send(typed(device))
      yield* reply.reached
      const unsent = ChoiceDelivery.cases.Unsent.make({})
      lastWorker(device).tell(sharedWith({ device, paused: false, deliveries: [unsent] }))
      yield* until(() => O.exists(device.row(), ({ pending }) => pending === 1))
      const during = yield* lost
      expect(during).toEqual({ files: 1, decisions: 1 })
      lastWorker(device).tell(sharedWith({ device, paused: false, deliveries: [] }))
      yield* until(() => O.exists(device.row(), ({ pending }) => pending === 0))
      const settled = yield* lost
      expect(settled).toEqual({ files: 1, decisions: 0 })
      yield* reply.release
      yield* tab.opened
      yield* until(() => O.exists(device.row(), ({ sharedFile }) => O.isSome(sharedFile)))
      const after = yield* lost
      expect(after).toEqual({ files: 0, decisions: 0 })
    })
  )

  // Breaks when only the end of a press lets the file go: one interrupted press then asks at every sign-out.
  it.live(
    "stops counting the file once the draft was read again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* sharedDevice()
      const reply = device.holdReply()
      tab.runtime.send(typed(device))
      yield* reply.reached
      tab.runtime.openWorkspace("Local")
      yield* reply.release
      yield* tab.opened
      yield* until(() => O.exists(device.row(), ({ sharedFile }) => O.isSome(sharedFile)))
      const after = yield* lost
      expect(after).toEqual({ files: 0, decisions: 0 })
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
