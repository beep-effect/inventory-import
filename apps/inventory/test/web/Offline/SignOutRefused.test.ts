/**
 * What the offline page makes of a sign-out that the ordinary app began and nobody finished. The rule that would hurt
 * if wrong: the server refuses to sign somebody out, and the offline page then erases the only copy of their work.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { vi } from "vitest"

import type { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { closeTabs, draftAccount, openDevice, openTab } from "../support/device.ts"

afterEach(() => {
  closeTabs()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type Device = Effect.Success<ReturnType<typeof openDevice>>

type Tab = Effect.Success<ReturnType<typeof openTab>>

/** Whether the page shows the draft. */
const showsDraft = ({ runtime }: Tab) =>
  runtime.View.$match(runtime.localRegistry.get(runtime.view), {
    Opening: () => false,
    Locked: () => false,
    Workspace: ({ draft }) => O.isSome(draft)
  })
/** What the ordinary app does before it asks the server to end the session. */
const beginsSignOut = Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
  const { fencePrivate } = yield* Effect.promise(() => import("../../../src/web/Offline/Cleanup.browser.ts"))
  yield* fencePrivate(draftAccount)
})
const marksOf = (device: Device) => O.map(device.row(), Struct.pick(["clearing", "locked", "signingOut"]))
const untouched = O.some({ clearing: false, locked: false, signingOut: false })
const fenced = O.some({ clearing: false, locked: true, signingOut: true })

describe("the offline page after a sign-out that was refused", () => {
  // Breaks when the ordinary app marks a file for removal before the server has ended the session.
  it.live(
    "has the draft for the same person after an online check, although the ordinary page was closed at once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const device = yield* openDevice()
      vi.resetModules()
      yield* beginsSignOut()
      const offline = yield* openTab({ online: false })
      yield* offline.opened
      expect([showsDraft(offline), marksOf(device), device.deleted]).toEqual([false, fenced, []])
      offline.close()
      const online = yield* openTab({ online: true })
      online.runtime.openWorkspace("Recheck")
      yield* online.opened
      expect([showsDraft(online), marksOf(device), device.deleted]).toEqual([true, untouched, []])
    })
  )

  // Breaks when an open offline page keeps the note of the sign-out after the server let the person in again.
  it.live(
    "has the draft in a page that was open all the time, once its person checks the access online",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
      const device = yield* openDevice()
      const tab = yield* openTab({ online: true })
      yield* tab.opened
      yield* beginsSignOut()
      tab.hearIndex()
      yield* tab.opened
      expect(marksOf(device)).toEqual(fenced)
      tab.runtime.openWorkspace("Recheck")
      yield* tab.opened
      expect([showsDraft(tab), marksOf(device), device.deleted]).toEqual([true, untouched, []])
    })
  )
})
