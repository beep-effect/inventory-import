/**
 * How often the relay tries again when a database cannot be reached.
 *
 * @packageDocumentation
 */

import * as Schedule from "effect/Schedule"

/**
 * Four more tries, over 15 seconds.
 *
 * @category constants
 */
export const lostStorage = Schedule.max([Schedule.exponential("1 second"), Schedule.recurs(4)])
