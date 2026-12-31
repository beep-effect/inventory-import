/**
 * What a person typed into a cell of the offline page and has not left yet, when the network comes back. It is saved
 * nowhere, and a check of their access opens the page again.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { afterEach, vi } from "vitest"

import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Command, SharingCommand } from "@inventory/catalog-local/Draft"

import type { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import { closeTabs, openDevice, openTab, typed } from "../support/device.ts"
import { settle, until } from "../support/root.ts"

afterEach(() => {
  closeTabs()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type Tab = Effect.Success<ReturnType<typeof openTab>>

const row = RowId.make("row-2")
/** Gives the page its turns where nothing may happen. */
const rest = Effect.replicateEffect(settle, 20, { discard: true })

/** What is on screen, and whether the page may send. */
const seen = ({ runtime }: Tab) => {
  const { localRegistry, sending, view, View } = runtime
  const page = View.$match(localRegistry.get(view), {
    Opening: () => "Opening",
    Locked: ({ problem }) => problem.reason,
    Workspace: () => "Workspace"
  })
  return { page, sending: localRegistry.get(sending) }
}
const offline = { page: "Workspace", sending: false }
const checked = { page: "Workspace", sending: true }

/** A page opened without a network, with typed text in a cell, that hears that the network is back. */
const backOnline = Effect.fnUntraced(function* (holds: () => boolean): Effect.fn.Return<{
  readonly device: Effect.Success<ReturnType<typeof openDevice>>
  readonly tab: Tab
}> {
  const device = yield* openDevice()
  const tab = yield* openTab({ online: false })
  tab.runtime.typeInCell({ row, holds })
  tab.reconnect()
  yield* rest
  expect([seen(tab), device.asked]).toEqual([offline, []])
  return { device, tab }
})

// Breaks when the news is dropped because nothing is open yet: the page stays offline until the person presses.
it.live(
  "checks once the saved work is open when the network comes back while it is still being read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const device = yield* openDevice()
    const tab = yield* openTab({ online: false })
    tab.close()
    tab.comeBack({ online: false })
    expect(seen(tab).page).toBe("Opening")
    tab.reconnect()
    yield* until(() => seen(tab).sending)
    yield* tab.opened
    expect([seen(tab), device.asked.length]).toEqual([checked, 1])
  })
)

describe("the check of a page whose network came back while a person types", () => {
  // Breaks when the page opens again at once: the cell leaves the screen without a blur, and its text is saved nowhere.
  it.live(
    "waits until the cell is left and its value saved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* backOnline(() => true)
      const saving = device.holdRequest()
      tab.runtime.send(typed(device))
      tab.runtime.leaveCell(row)
      yield* saving.reached
      yield* rest
      expect([seen(tab), device.asked]).toEqual([offline, []])
      yield* saving.release
      yield* until(() => seen(tab).sending)
      yield* tab.opened
      expect([seen(tab), device.asked.length]).toEqual([checked, 1])
      expect(A.countBy(device.commands, Command.guards.Continue)).toBe(1)
    })
  )

  // Breaks when the page says that nothing is sent while its worker sends again, and when the page shares the file at
  // once, for that press would disable the cell.
  it.live(
    "leaves a page that was checked before saying that it sends, and shares the file only after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const device = yield* openDevice({ empty: true })
      const tab = yield* openTab({ online: true })
      tab.disconnect()
      tab.runtime.chooseFile(new File(["sku\nSHH-9574\n"], "items_clean.csv"))
      yield* until(() => device.draft.pipe(MutableRef.get, O.isSome))
      yield* tab.opened
      const { source } = device.draft.pipe(MutableRef.get, O.getOrThrow)
      tab.runtime.typeInCell({ row, holds: () => true })
      const saving = device.holdRequest()
      tab.runtime.send(typed({ draftId: source.id }))
      yield* saving.reached
      expect(seen(tab)).toEqual(offline)
      tab.reconnect()
      yield* saving.release
      yield* tab.opened
      yield* rest
      const mayWorkerSend = A.map(
        A.filter(device.workers, (worker) => worker.running()),
        ({ sharesAs }) => O.isSome(sharesAs)
      )
      expect([seen(tab), mayWorkerSend]).toEqual([checked, [true]])
      expect([device.asked.length, A.countBy(device.commands, SharingCommand.guards.Share)]).toEqual([1, 0])
      tab.runtime.leaveCell(row)
      yield* until(() => A.some(device.commands, SharingCommand.guards.Share))
      expect([seen(tab), device.asked.length]).toEqual([checked, 2])
    })
  )

  // Breaks when the page opens again while the worker still works on a press: nobody would hear its answer.
  it.live(
    "waits for a press about sharing to end",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* backOnline(() => true)
      const saving = device.holdRequest()
      tab.runtime.share(SharingCommand.cases.Share.make({ id: device.draftId }))
      yield* saving.reached
      tab.runtime.leaveCell(row)
      yield* rest
      expect([seen(tab), device.asked]).toEqual([offline, []])
      yield* saving.release
      yield* until(() => seen(tab).sending)
      expect(device.asked).toHaveLength(1)
    })
  )

  // Breaks when only leaving the cell ends the wait: a cell with its saved value again would keep the page offline.
  it.live(
    "is made by the page's next round once the cell holds its saved value again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const text = MutableRef.make("38")
      const { device, tab } = yield* backOnline(() => MutableRef.get(text) !== "3845")
      tab.round()
      yield* rest
      expect([seen(tab), device.asked]).toEqual([offline, []])
      MutableRef.set(text, "3845")
      tab.round()
      yield* until(() => seen(tab).sending)
      expect(device.asked).toHaveLength(1)
    })
  )

  // Breaks when the page checks without a network: it would lock, although the person may go on working offline.
  it.live(
    "is not made when the network went again meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* backOnline(() => true)
      tab.disconnect()
      tab.runtime.leaveCell(row)
      yield* rest
      expect([seen(tab), device.asked]).toEqual([offline, []])
    })
  )

  // Breaks when a check throws away a change that was not saved, or when the last save forgets that a check is due.
  it.live(
    "waits for a change that could not be saved, and is made once the last save is reopened",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { device, tab } = yield* backOnline(() => true)
      device.hasRoom(false)
      tab.runtime.send(typed(device))
      tab.runtime.leaveCell(row)
      yield* tab.opened
      device.hasRoom(true)
      tab.round()
      yield* rest
      expect([seen(tab), device.asked]).toEqual([offline, []])
      tab.runtime.openWorkspace("Local")
      yield* until(() => seen(tab).sending)
      expect(device.asked).toHaveLength(1)
    })
  )

  // Breaks when the wait for the typed text also keeps a page open whose permission has ended.
  it.live(
    "does not keep a locked draft on screen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const { device, tab } = yield* backOnline(() => true)
      const { updateRow } = yield* Effect.promise(() => import("../../../src/web/Offline/Index.browser.ts"))
      const { enrollment } = O.getOrThrow(device.row())
      yield* updateRow({
        expected: enrollment,
        run: ({ keep, row }) => keep(Prepared.make(Struct.assign(row, { locked: true })))
      })
      tab.look()
      yield* until(() => seen(tab).page === "Locked")
      tab.round()
      yield* rest
      expect(seen(tab)).toEqual({ page: "Locked", sending: false })
    })
  )
})
