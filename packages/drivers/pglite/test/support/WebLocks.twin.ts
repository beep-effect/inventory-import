/**
 * Web Locks in memory, each held alone. The driver's tests use it on every Node, since the pinned one has no
 * `navigator.locks` and a newer one has. One queue serves every name, so a second name waits for the first.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import type * as Scope from "effect/Scope"
import * as Semaphore from "effect/Semaphore"

type Granted = (lock: Lock) => Promise<unknown>

const makeLocks = () => {
  const queue = Semaphore.makeUnsafe(1)
  const held = MutableRef.make(A.empty<Lock>())
  const hold = (lock: Lock) =>
    Effect.acquireRelease(
      Effect.sync(() => MutableRef.update(held, A.append(lock))),
      () =>
        Effect.sync(() =>
          MutableRef.update(
            held,
            A.filter((other) => other !== lock)
          )
        )
    )
  return {
    request: dual<
      (options: LockOptions, granted: Granted) => (name: string) => Promise<unknown>,
      (name: string, options: LockOptions, granted: Granted) => Promise<unknown>
    >(3, (name: string, options: LockOptions, granted: Granted) => {
      const lock: Lock = { name, mode: "exclusive" }
      return hold(lock).pipe(
        Effect.andThen(Effect.promise(() => granted(lock))),
        Effect.scoped,
        queue.withPermit,
        (asked) => Effect.runPromise(asked, options)
      )
    }),
    query: () => Effect.runPromise(Effect.sync(() => ({ held: MutableRef.get(held) })))
  }
}

/** Puts the twin where the browser keeps its own locks until the scope closes. */
export const webLocksTwin: Effect.Effect<void, never, Scope.Scope> = Effect.acquireRelease(
  Effect.sync(() => {
    Object.defineProperty(navigator, "locks", { configurable: true, value: makeLocks() })
  }),
  () => Effect.sync(() => Reflect.deleteProperty(navigator, "locks"))
)
