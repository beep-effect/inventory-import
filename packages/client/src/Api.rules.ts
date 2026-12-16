/**
 * The API seam's plain helpers: an answer kept when the new one says the same, the next microtask, and what to do once
 * an Effect has ended. The one thing a reader must not break: `onceEnded` never runs its follow-up inside the call that
 * started the work, so an answer that comes at once never sets an atom from inside another atom's write.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as O from "effect/Option"

/**
 * The answer held when the new one says the same thing, Effect values included; otherwise the new one.
 *
 * @category combinators
 */
export const keepWhenEqual: {
  /**
   * Data-last. Using the first answer when nothing is held.
   *
   * **Example** (Using the first answer when nothing is held)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { keepWhenEqual } from "@inventory/client/Api.rules"
   *
   * keepWhenEqual(3)(O.none()) // => 3
   * ```
   */
  <A>(answered: A): (held: O.Option<A>) => A
  /**
   * Data-first. Replacing a previous answer.
   *
   * **Example** (Replacing a previous answer)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { keepWhenEqual } from "@inventory/client/Api.rules"
   *
   * keepWhenEqual(O.some(2), 3) // => 3
   * ```
   */
  <A>(held: O.Option<A>, answered: A): A
} = dual(2, <A>(held: O.Option<A>, answered: A): A =>
  O.isSome(held) && Eq.equals(held.value, answered) ? held.value : answered
)

/**
 * The next microtask, the turn a Promise's callback waited for: after everything that is running now, before the
 * browser handles another event or paints. What waits on it never runs inside the call that started it.
 *
 * @category programs
 */
export const nextMicrotask: Effect.Effect<void> = Effect.callback<void>((resume) => {
  queueMicrotask(() => resume(Effect.void))
})

/**
 * What to do once `self` has ended, given how it ended: what `.then(onSuccess, onFailure)` of its Promise did, an
 * interrupt included. `ended` never runs inside the call that started `self`: it waits for the next microtask
 * (`nextMicrotask`), as a Promise's callback did, so a stand-in that answers at once, or an answer delivered from
 * inside an atom registry's subscriber, never sets an atom from inside another atom's write. A throw in `ended` is
 * logged at Error. The Effect never fails, so a forked fiber ends quietly, as a handled Promise did.
 *
 * @category combinators
 */
export const onceEnded: {
  /**
   * Data-last: supply the follow-up before the work.
   *
   * **Example** (Delivering a successful result to the follow-up)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Exit from "effect/Exit"
   * import { onceEnded } from "@inventory/client/Api.rules"
   *
   * const seen: Array<number> = []
   * const finish = onceEnded((exit: Exit.Exit<number, never>) => {
   *   if (Exit.isSuccess(exit)) seen.push(exit.value)
   * })
   * const ready = Effect.succeed(7)
   * await ready.pipe(finish, Effect.runPromise)
   * seen
   * // => [7]
   * ```
   */
  <A, E>(ended: (exit: Exit.Exit<A, E>) => void): <R>(self: Effect.Effect<A, E, R>) => Effect.Effect<void, never, R>
  /**
   * Data-first: run the follow-up after the supplied work.
   *
   * **Example** (Reporting failure while letting the caller finish)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Exit from "effect/Exit"
   * import { onceEnded } from "@inventory/client/Api.rules"
   *
   * const seen: Array<boolean> = []
   * const watched = onceEnded(Effect.fail("offline"), (exit) => { seen.push(Exit.isFailure(exit)) })
   * await Effect.runPromise(watched)
   * seen
   * // => [true]
   * ```
   */
  <A, E, R>(self: Effect.Effect<A, E, R>, ended: (exit: Exit.Exit<A, E>) => void): Effect.Effect<void, never, R>
} = dual(
  2,
  <A, E, R>(self: Effect.Effect<A, E, R>, ended: (exit: Exit.Exit<A, E>) => void): Effect.Effect<void, never, R> =>
    self.pipe(
      Effect.onExit((exit) =>
        nextMicrotask.pipe(
          Effect.andThen(Effect.sync(() => ended(exit))),
          Effect.catchCause((cause) => Effect.logError("A follow-up failed after its work ended", cause))
        )
      ),
      // `ended` was handed how it ended: nothing of it is left to say here.
      Effect.exit,
      Effect.asVoid
    )
)
