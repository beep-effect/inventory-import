/**
 * The Web Locks stand-in shared by the tabs in TabRows. A request starts on the next microtask and a granted lock
 * stays held until its callback settles. A test can delay a query after its snapshot has been taken.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"

const nextMicrotask = Effect.callback<void>((resume) => {
  queueMicrotask(() => resume(Effect.void))
})

interface WaitingLock {
  readonly lock: Lock
  readonly granted: Deferred.Deferred<void>
}

/** One lock manager for all the tabs in the test. */
export const makeWebLocks = () => {
  let held: ReadonlyArray<Lock> = []
  let queued: ReadonlyArray<WaitingLock> = []
  const queryGate = MutableRef.make(O.none<Deferred.Deferred<void>>())

  const free = (lock: Lock): boolean =>
    !A.some(held, (other) => other.name === lock.name && (lock.mode === "exclusive" || other.mode === "exclusive"))

  const release = Effect.fnUntraced(function* (lock: Lock): Effect.fn.Return<void> {
    held = A.filter(held, (entry) => entry !== lock)
    // Retry the queue in request order whenever a callback lets its lock go.
    for (const waiting of queued) {
      if (!free(waiting.lock)) continue
      queued = A.filter(queued, (entry) => entry !== waiting)
      held = A.append(held, waiting.lock)
      yield* Deferred.succeed(waiting.granted, undefined)
    }
  })

  // The app's Web Locks edge (`holdLock`) always asks with all three values, so the data-first form is what runs.
  const locks = {
    request: dual<
      (options: LockOptions, callback: (lock: Lock | null) => Promise<unknown>) => (name: string) => Promise<unknown>,
      (name: string, options: LockOptions, callback: (lock: Lock | null) => Promise<unknown>) => Promise<unknown>
    >(3, (name: string, options: LockOptions, callback: (lock: Lock | null) => Promise<unknown>): Promise<unknown> =>
      nextMicrotask.pipe(
        Effect.andThen(
          Effect.gen(function* () {
            const lock: Lock = { name, mode: options.mode ?? "exclusive" }
            if (free(lock) && !A.some(queued, (entry) => entry.lock.name === name)) {
              held = A.append(held, lock)
            } else {
              if (options.ifAvailable === true) return yield* Effect.promise(() => callback(null))
              const granted = yield* Deferred.make<void>()
              queued = A.append(queued, { lock, granted })
              yield* Deferred.await(granted)
            }
            return yield* Effect.promise(() => callback(lock)).pipe(Effect.ensuring(release(lock)))
          })
        ),
        Effect.runPromise
      )
    ),
    query(): Promise<LockManagerSnapshot> {
      const snapshot = { held: A.map(held, ({ name }) => ({ name })) }
      const readSnapshot = queryGate.current.pipe(
        O.match({
          onNone: () => Effect.succeed(snapshot),
          onSome: (until) =>
            Deferred.await(until).pipe(
              // Keep the extra microtask before handing the captured snapshot back to the caller.
              Effect.andThen(nextMicrotask),
              Effect.as(snapshot)
            )
        })
      )
      return Effect.runPromise(readSnapshot)
    }
  }

  /** Simulate the tab disappearing, so its presence lock is absent from the next query. */
  const close = (name: string): void => {
    held = O.match(
      A.findFirstIndex(held, (lock) => lock.name === name),
      {
        onNone: () => held,
        onSome: (index) => A.remove(held, index)
      }
    )
  }

  return { locks, queryGate, close }
}
