/**
 * The browser's Web Locks as Effects. The one thing a reader must not break: a lock asked for through `holdLock` is
 * held exactly as long as the scope it was asked in stays open, and is let go when that scope closes, however it ends.
 *
 * Web Locks holds a lock until the Promise its granted callback returns settles, so holding one needs a Promise handed
 * to the browser. This module is the one place that hands it one (a `promiseEntryPoints` entry of `laws promises`):
 * every caller writes Effects only, and a request the browser rejects is a `LockRefused`, not a defect.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

/** The browser refused to ask for a lock (an origin without locks, a request aborted): nothing is held. */
export class LockRefused extends S.TaggedError<LockRefused, { readonly brand: unique symbol }>()(
  "LockRefused",
  {
    lock: S.String.annotateKey({ description: "The name of the requested lock" }),
    reason: S.String.annotateKey({ description: "Why the browser refused the lock request" })
  },
  { description: "A lock request the browser refused" }
) {}
/** `LockRefused` written out. */
export declare namespace LockRefused {
  export interface Encoded {
    readonly _tag: "LockRefused"
    readonly lock: string
    readonly reason: string
  }
}

/** What to ask the browser for: a lock's name, and how (`ifAvailable`, `mode`). */
export interface LockAsked {
  readonly locks: LockManager
  readonly name: string
  readonly options: LockOptions
}

/**
 * Holds the lock `name` until the scope closes: true once this page holds it, or false at once when `ifAvailable` is
 * asked and another holds it (then nothing is held). Without `ifAvailable` it waits for the lock as long as another
 * holds it.
 *
 * @example
 * Effect.scoped(Effect.andThen(holdLock({ locks, name: "inventory-tab:6f1c…", options: { ifAvailable: true } }), work))
 */
export const holdLock = Effect.fn("Locks.holdLock")(function* (
  asked: LockAsked
): Effect.fn.Return<boolean, LockRefused, Scope.Scope> {
  const granted = yield* Deferred.make<boolean, LockRefused>()
  const released = yield* Deferred.make<void>()
  const services = yield* Effect.context<never>()
  const run = Effect.runPromiseWith(services)
  yield* Effect.addFinalizer(() => Deferred.succeed(released, undefined))
  const request = Effect.tryPromise({
    try: () =>
      asked.locks.request(asked.name, asked.options, (lock) =>
        O.match(O.fromNullOr(lock), {
          // Held by another: the browser is told at once that nothing was done with it.
          onNone: () => run(Deferred.succeed(granted, false)),
          // Held by this page until the scope closes: the browser lets it go when this settles.
          onSome: () => run(Effect.andThen(Deferred.succeed(granted, true), Deferred.await(released)))
        })
      ),
    catch: (cause) => LockRefused.make({ lock: asked.name, reason: Formatter.format(cause) })
  })
  yield* Effect.forkScoped(Effect.catch(request, (refused) => Deferred.fail(granted, refused)))
  return yield* Deferred.await(granted)
})

/**
 * Waits for the lock `name`, then lets it go at once: what was holding it is over by then.
 *
 * @example
 * waitForLock({ locks, name: "inventory-taking:6f1c…", options: { mode: "exclusive" } })
 */
export const waitForLock = (asked: LockAsked): Effect.Effect<void, LockRefused> =>
  holdLock(asked).pipe(Effect.scoped, Effect.asVoid)

/** The names of the locks held now, by any tab of this origin. */
export const heldLocks = (locks: LockManager): Effect.Effect<ReadonlyArray<string>, LockRefused> =>
  Effect.map(
    Effect.tryPromise({
      try: () => locks.query(),
      catch: (cause) => LockRefused.make({ lock: "query", reason: Formatter.format(cause) })
    }),
    (snapshot) =>
      O.match(O.fromUndefinedOr(snapshot.held), {
        onNone: A.empty<string>,
        onSome: (held) => A.getSomes(A.map(held, (lock) => O.fromUndefinedOr(lock.name)))
      })
  )
