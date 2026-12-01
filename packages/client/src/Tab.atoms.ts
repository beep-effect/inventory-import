/**
 * This tab among the person's tabs, as an atom: its id, kept for a reload of the tab in the tab's own storage, and the
 * browser lock it holds for as long as the page is open, so another tab can tell it is gone (Benjamin, 2026-11-20,
 * "Each tab keeps its own"). The one thing a reader must not break: one id per tab for the page's life. The id and its
 * lock are one keep-alive atom, read once per page, so a screen drawn again never asks for the lock again (a lock asked
 * for twice by one page is found held, and would take the page a second id); and the app reads it at page start, so a
 * tab on the sign-in page, or still loading its workspace, counts as open.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Atom from "effect/reactivity/Atom"

import { pageRuntime } from "@beep/browser/PageRuntime.runtime"

import type { LockRefused } from "./Locks.browser.ts"
import { holdLock, waitForLock } from "./Locks.browser.ts"
import { browserLocks, tabStorage } from "./Storage.browser.ts"

/** Where a tab keeps its id: in the tab's own storage, which a reload of the tab keeps and a new tab does not. */
const tabSlot = "inventory:tab"

/** The id this tab had before a reload, if its storage kept one (none where reading it is refused, or no window). */
const keptId = (): O.Option<string> => tabStorage.read(tabSlot)

/** A new id for this tab, kept for a reload of it (where the tab's storage refuses, a reload is another tab). */
const newId = (): string => {
  const id = SecureRandom.uuidV4Unsafe()
  // Storage refused: the id lasts as long as the page.
  tabStorage.write(tabSlot, id)
  return id
}

/**
 * The lock a tab holds for as long as it is open: another tab tells it is gone when nobody holds it.
 *
 * @example lockOf("6f1c…") // "inventory-tab:6f1c…"
 */
export const lockOf = (tab: string): string => `inventory-tab:${tab}`

/**
 * The lock another tab holds (shared) while it takes up what the tab of this id kept, believing it gone. The tab takes
 * it whole, once, before its id is its own: a take-up that had begun is over by then, so what it kept is read by one of
 * the two, never both; and one that begins later finds the tab's own lock held.
 *
 * @example takingOf("6f1c…") // "inventory-taking:6f1c…"
 */
export const takingOf = (tab: string): string => `inventory-taking:${tab}`

/** The browser's locks, or none where it has none (an old browser, a test). */
export { browserLocks } from "./Storage.browser.ts"

/**
 * The id this tab holds its lock under, starting from `first`: an id whose lock another open tab holds (this tab is a
 * copy of it) is given up for a new one. Once the lock is held, the taking-up lock is waited for (`takingOf`), so what
 * another tab began to take up under this id is over first. The lock is held until the scope closes.
 */
const ownId = Effect.fn("Tab.ownId")(function* (input: {
  readonly locks: LockManager
  readonly first: string
}): Effect.fn.Return<string, LockRefused, Scope.Scope> {
  const { locks } = input
  let tab = input.first
  while (!(yield* holdLock({ locks, name: lockOf(tab), options: { ifAvailable: true } }))) tab = newId()
  yield* waitForLock({ locks, name: takingOf(tab), options: { mode: "exclusive" } })
  return tab
})

/**
 * This tab's id, once it is the tab's own: none until the tab holds its lock. A tab opened as a copy of another (its
 * storage copied, the id with it) finds the lock held and takes a new id, so two open tabs never share one, and nothing
 * is kept or counted under the copied id. A tab that loads while another is taking up what it kept (it counted as
 * gone: the browser had discarded it) waits for that to be over first (`takingOf`). Where the browser has no locks, or
 * refuses to ask for one, the kept id (or a new one) at once: as a browser without locks, a reload of the tab is
 * then the only other tab told apart.
 */
export const thisTab: Atom.Atom<O.Option<string>> = Atom.readable((get): O.Option<string> => {
  const first = O.match(keptId(), { onSome: identity, onNone: newId })
  const available = browserLocks()
  if (O.isNone(available)) return O.some(first)
  // Held for the page's life: the scope stays open until the atom is let go, which the app never does.
  const held = pageRuntime().runFork(
    ownId({ locks: available.value, first }).pipe(
      Effect.catchTag("LockRefused", () =>
        Effect.logWarning("The browser refused a tab lock.").pipe(
          Effect.annotateLogs("errorTag", "LockRefused"),
          Effect.as(first)
        )
      ),
      Effect.andThen((tab) => Effect.sync(() => get.setSelf(O.some(tab)))),
      Effect.andThen(Effect.never),
      Effect.scoped
    )
  )
  get.addFinalizer(() => held.interruptUnsafe())
  return O.none()
}).pipe(Atom.keepAlive)
