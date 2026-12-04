/**
 * Where focus goes when the browser gives it back. The one thing a reader must not break: the listener is always
 * removed, after the first focus that comes back or when the time runs out, so a later focus is never moved.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

/**
 * Waits for the first focus the page gives back within `within`: when it lands on an element that has the attribute
 * `marked`, runs `move` (moves focus on, to where the person was). Some once the first focus came back, whatever it
 * landed on; none when none came in time. A dialog that hands focus back to the button that opened it is the case:
 * the Review step passes `data-import-button` and one second, so the person lands on the line that stopped the import.
 *
 * @example focusReturned({ marked: "data-import-button", move: go, within: Duration.seconds(1) })
 *
 * @category programs
 */
export const focusReturned = (input: {
  readonly marked: string
  readonly move: () => void
  readonly within: Duration.Input
}): Effect.Effect<O.Option<void>> =>
  Effect.callback<void>((resume) => {
    const back = (event: FocusEvent): void => {
      document.removeEventListener("focusin", back)
      if (event.target instanceof HTMLElement && event.target.hasAttribute(input.marked)) input.move()
      resume(Effect.void)
    }
    document.addEventListener("focusin", back)
    return Effect.sync(() => document.removeEventListener("focusin", back))
  }).pipe(Effect.timeoutOption(input.within))
