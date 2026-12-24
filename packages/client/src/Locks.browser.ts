/**
 * The browser's Web Locks as Effects. The one thing a reader must not break: a lock asked for through `holdLock` is
 * held exactly as long as the scope it was asked in stays open, and is let go when that scope closes, however it ends.
 *
 * **Details**
 *
 * Web Locks holds a lock until the Promise its granted callback returns settles, so holding one needs a Promise handed
 * to the browser. The shared `@beep/browser/Locks` edge hands it one for pages and workers:
 * every caller writes Effects only, and a request the browser rejects is a `LockRefused`, not a defect.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { requestLock } from "@beep/browser/Locks"

import { $I } from "./internal/identity.ts"

/**
 * A lock request the browser refused
 *
 * **Details**
 *
 * The browser refused to ask for a lock (an origin without locks, a request aborted): nothing is held.
 *
 * @see {@link LockRefused.Encoded} for fields such as `_tag` and `lock`
 * @category errors
 */
export class LockRefused extends S.TaggedError<LockRefused, { readonly brand: unique symbol }>($I.id("LockRefused"))(
  "LockRefused",
  {
    lock: S.String.annotateKey({ description: "The name of the requested lock" }),
    reason: S.String.annotateKey({ description: "Why the browser refused the lock request" })
  },
  { description: "A lock request the browser refused" }
) {
  /** Translate a rejected request for the named browser lock. */
  static readonly fromRequestError = (lock: string) => (cause: unknown) =>
    LockRefused.make({ lock, reason: Formatter.format(cause) })

  /** Translate a browser failure to query its locks. */
  static readonly fromQueryError = (cause: unknown) =>
    LockRefused.make({ lock: "query", reason: Formatter.format(cause) })
}
export declare namespace LockRefused {
  /**
   * `LockRefused` written out.
   *
   * @see {@link LockRefused} for the schema that checks fields such as `_tag` and `lock`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LockRefused"
    readonly lock: string
    readonly reason: string
  }
}

/**
 * What to ask the browser for: a lock's name, and how (`ifAvailable`, `mode`).
 *
 * @category models
 */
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
 * **Details**
 *
 * Use an available-only lock for work that one tab should perform. Start that work only when the returned
 * boolean is true, and keep it in the same scope so the tab holds the lock until the work finishes.
 *
 * @category programs
 */
export const holdLock = Effect.fn("Locks.holdLock")(function* (
  asked: LockAsked
): Effect.fn.Return<boolean, LockRefused, Scope.Scope> {
  return yield* requestLock({ ...asked, refused: LockRefused.fromRequestError(asked.name) })
})

/**
 * Waits for the lock `name`, then lets it go at once: what was holding it is over by then.
 *
 * **Details**
 *
 * A tab waiting for another tab to finish taking an import asks for its exclusive lock. When the wait completes,
 * the first tab has released it and the waiting tab can reread the import.
 *
 * @category programs
 */
export const waitForLock = (asked: LockAsked): Effect.Effect<void, LockRefused> =>
  holdLock(asked).pipe(Effect.scoped, Effect.asVoid)

/**
 * The names of the locks held now, by any tab of this origin.
 *
 * @category programs
 */
export const heldLocks = (locks: LockManager): Effect.Effect<ReadonlyArray<string>, LockRefused> =>
  Effect.map(
    Effect.tryPromise({
      try: () => locks.query(),
      catch: LockRefused.fromQueryError
    }),
    (snapshot) =>
      O.match(O.fromUndefinedOr(snapshot.held), {
        onNone: A.empty<string>,
        onSome: (held) =>
          A.filterMap(
            held,
            Filter.fromPredicateOption((lock) => O.fromUndefinedOr(lock.name))
          )
      })
  )
