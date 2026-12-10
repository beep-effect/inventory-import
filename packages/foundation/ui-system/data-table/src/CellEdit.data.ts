/**
 * The cell edit machine's starting state.
 *
 * @packageDocumentation
 */

import { State } from "./values/State.value.ts"

/**
 * A cell starts reading.
 *
 * @category constructors
 */
export const initial: State = State.cases.Reading.make({})
