/**
 * {@link evolveBy} builds an {@link Evolve} that folds an event into its aggregate's state. Call it with the
 * state and event together or pipe the state into the function that takes the event.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

/**
 * What an event makes of a state, data-first (`evolve(state, event)`) or data-last (`evolve(event)(state)`).
 *
 * @see {@link evolveBy} for how to construct a function with both call signatures
 * @category models
 */
export type Evolve<State, Event> = {
  (e: Event): (s: State) => State
  (s: State, e: Event): State
}

/**
 * An event's `evolve`, from what it makes of a state.
 *
 * **Details**
 *
 * `f` reads the state before the event and the event, and gives the state after it. The resulting {@link Evolve}
 * takes the state first or the event alone for a pipe.
 *
 * @category constructors
 */
export const evolveBy = <State, Event>(f: (s: State, e: Event) => State): Evolve<State, Event> => dual(2, f)
