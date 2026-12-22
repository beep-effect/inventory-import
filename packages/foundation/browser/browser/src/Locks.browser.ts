/**
 * The one Web Locks callback for pages and workers. The browser holds a lock until the Effect scope ends.
 *
 * @packageDocumentation
 */

import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

/** Whether a lock request waits in the browser's queue: anything but `ifAvailable` and `steal`, which answer at once. */
const canQueue = (options: LockOptions): boolean => options.ifAvailable !== true && options.steal !== true

/**
 * Holds the lock `name` until the scope closes: true once this page holds it, or false at once when `ifAvailable` is
 * asked and another holds it (then nothing is held). Without `ifAvailable` it waits for the lock as long as another
 * holds it.
 *
 * **Details**
 *
 * Use an available-only lock for work that one tab should perform. Start that work only when the returned
 * boolean is true, and keep it in the same scope so the tab holds the lock until the work finishes.
 *
 * @category programs
 */
export const requestLock = Effect.fn("Locks.requestLock")(function* <E>(asked: {
  readonly locks: LockManager
  readonly name: string
  readonly options: LockOptions
  readonly refused: (cause: unknown) => E
}): Effect.fn.Return<boolean, E, Scope.Scope> {
  const granted = yield* Deferred.make<boolean, E>()
  const released = yield* Deferred.make<void>()
  const services = yield* Effect.context<never>()
  const run = Effect.runPromiseWith(services)
  yield* Effect.addFinalizer(() => Deferred.succeed(released, undefined))
  const request = Effect.tryPromise({
    // A request that can queue is aborted when the scope closes, so its callback never takes the lock after its owner
    // has gone. One that cannot queue (`ifAvailable`, `steal`) is answered at once; the browser refuses a signal on it.
    try: (signal) =>
      asked.locks.request(asked.name, canQueue(asked.options) ? { ...asked.options, signal } : asked.options, (lock) =>
        O.match(O.fromNullOr(lock), {
          // Held by another: the browser is told at once that nothing was done with it.
          onNone: () => granted.pipe(Deferred.succeed(false), run),
          // Held by this page until the scope closes: the browser lets it go when this settles.
          onSome: () => granted.pipe(Deferred.succeed(true), Effect.andThen(Deferred.await(released)), run)
        })
      ),
    catch: asked.refused
  })
  yield* request.pipe(
    Effect.catch((refused) => Deferred.fail(granted, refused)),
    Effect.forkScoped
  )
  return yield* Deferred.await(granted)
})
