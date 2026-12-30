/**
 * Web Locks in memory. The driver's tests use it on every Node, since the pinned one has no `navigator.locks` and a
 * newer one has. It grants every request at once and lets a test see who holds what, so a test opens one database at
 * a time.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import type * as Scope from "effect/Scope"

import { vi } from "vitest"

/** The browser's lock is held until what this returns has settled. */
type Granted = LockGrantedCallback<ReturnType<LockManager["request"]>>
type Settling = ReturnType<Granted>

/** What a request answers: at once, where the browser waits for the release. The driver reads only a refusal. */
const answered = vi.fn<() => Settling>().mockResolvedValue(undefined)

/** The browser's locks as a test sees them. */
export interface WebLocksTwin {
  /** The name of each lock held now, once for each holder. */
  readonly held: () => ReadonlyArray<string>
}

/** Puts the twin where the browser keeps its own locks until the scope closes. */
export const webLocksTwin: Effect.Effect<WebLocksTwin, never, Scope.Scope> = Effect.acquireRelease(
  Effect.sync(() => {
    const held = MutableRef.make(A.empty<Lock>())
    const letGo = (lock: Lock) => MutableRef.update(held, (locks) => A.filter(locks, (other) => other !== lock))
    const request = dual<
      (options: LockOptions, granted: Granted) => (name: string) => Settling,
      (name: string, options: LockOptions, granted: Granted) => Settling
    >(3, (name: string, _: LockOptions, granted: Granted) => {
      const lock: Lock = { name, mode: "exclusive" }
      MutableRef.update(held, A.append(lock))
      Effect.promise(() => granted(lock)).pipe(Effect.ensuring(Effect.sync(() => letGo(lock))), Effect.runFork)
      return answered()
    })
    Object.defineProperty(navigator, "locks", { configurable: true, value: { request } })
    return {
      held: () =>
        held.pipe(
          MutableRef.get,
          A.map((lock) => lock.name)
        )
    }
  }),
  () => Effect.sync(() => Reflect.deleteProperty(navigator, "locks"))
)
