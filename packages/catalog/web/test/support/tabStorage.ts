/**
 * The browser's storage as one tab of a browser without Web Locks has it: what a page keeps is read back as text, and
 * the tab's id is its own at once.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"

import { vi } from "vitest"

import { StorageTwin } from "@inventory/ui/StorageTwin"

/** What a page asks of the browser's storage. */
type TabStorage = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">

/** Puts an empty storage and no locks in the test's globals, and takes them out when its scope closes. */
export const installTabStorage = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly writes: ReadonlyArray<string>; readonly storage: TabStorage },
  never,
  Scope.Scope
> {
  const writes: Array<string> = []
  const saved: Record<string, string> = {}
  // The browser's Storage sets the order of its members.
  const storage = {
    get length() {
      return R.size(saved)
    },
    key: (index: number) => StorageTwin.key(R.keys(saved), index),
    getItem: (key: string) => StorageTwin.getItem(saved, key),
    setItem: (key: string, value: string) => {
      writes.push(value)
      saved[key] = value
    },
    removeItem: (key: string) => {
      delete saved[key]
    }
  } satisfies TabStorage
  // A browser without Web Locks, on every Node: Node 26 has `navigator.locks` and Node 22 has none, and with locks
  // the tab's id (`thisTab`) is settled on the page's runtime after `world.drain` has returned.
  yield* Effect.acquireRelease(
    Effect.sync(() => {
      vi.stubGlobal(
        "window",
        Object.assign(new EventTarget(), {
          localStorage: storage,
          sessionStorage: storage,
          location: { pathname: "/", search: "" }
        })
      )
      vi.stubGlobal("navigator", {})
    }),
    () => Effect.sync(() => vi.unstubAllGlobals())
  )
  return { writes, storage }
})
