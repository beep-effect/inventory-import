/**
 * One pending timer for one control on screen, as the filter menu, the range filter and the slider use it: starting it
 * again replaces the one waiting, and leaving the screen cancels it.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { pageRuntime } from "@beep/browser/PageRuntime"
import { perKey } from "@beep/browser/PerKey"

/**
 * One pending timer: starting it again replaces the one waiting.
 *
 * @category models
 */
export interface OneTimer {
  /** Runs `run` after `delay`, in place of anything still waiting. */
  readonly start: {
    /**
     * Data-last: the `delay` first, for a pipe from the callback.
     *
     * **Example** (Start a timer data-last)
     *
     * ```ts
     * import type * as Duration from "effect/Duration"
     * import { dual, pipe } from "effect/Function"
     * import type { OneTimer } from "@inventory/data-table/Timer.atoms"
     *
     * const timer: OneTimer = {
     *   start: dual(2, (_run: () => void, _delay: Duration.Input) => {}),
     *   cancel: () => {}
     * }
     * pipe(() => {}, timer.start("100 millis"))
     * ```
     */
    (delay: Duration.Input): (run: () => void) => void
    /**
     * Data-first: the callback and the `delay` before it runs.
     *
     * **Example** (Start a timer data-first)
     *
     * ```ts
     * import type * as Duration from "effect/Duration"
     * import { dual } from "effect/Function"
     * import type { OneTimer } from "@inventory/data-table/Timer.atoms"
     *
     * const timer: OneTimer = {
     *   start: dual(2, (_run: () => void, _delay: Duration.Input) => {}),
     *   cancel: () => {}
     * }
     * timer.start(() => {}, "100 millis")
     * ```
     */
    (run: () => void, delay: Duration.Input): void
  }
  /** Lets go of what is waiting, if anything. */
  readonly cancel: () => void
}

/**
 * A control's `OneTimer`, by its instance (its `useId`); read it with `useAtomValue` to keep it mounted. It is let go the
 * moment nobody reads it, and what waits is cancelled then, never run on the page the person went to.
 *
 * @category constructors
 */
export const timerOf = perKey((_instance: string) =>
  Atom.readable((get): OneTimer => {
    const waiting = MutableRef.make(O.none<Fiber.Fiber<void>>())
    const cancel = (): void => {
      waiting.pipe(
        MutableRef.get,
        O.map((fiber) => pageRuntime().runFork(Fiber.interrupt(fiber)))
      )
      MutableRef.set(waiting, O.none())
    }
    get.addFinalizer(cancel)
    return {
      start: dual(2, (run: () => void, delay: Duration.Input): void => {
        cancel()
        MutableRef.set(
          waiting,
          O.some(
            pageRuntime().runFork(
              Effect.sleep(delay).pipe(
                Effect.andThen(
                  Effect.sync(() => {
                    MutableRef.set(waiting, O.none())
                    run()
                  })
                )
              )
            )
          )
        )
      }),
      cancel
    }
  }).pipe(Atom.setIdleTTL(Duration.zero))
)
