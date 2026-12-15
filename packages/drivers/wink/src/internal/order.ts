/**
 * The orders the wink services rank and sort by: a number descending or ascending, and a string ascending, each read
 * from a projection of the value sorted.
 *
 * @packageDocumentation
 */

import * as Order from "effect/Order"

/**
 * Orders values by a number read from each, the largest first.
 *
 * @category constructors
 */
export const descendingNumber = <A>(f: (value: A) => number): Order.Order<A> =>
  Order.mapInput(Order.Number, (value: A) => -f(value))

/**
 * Orders values by a number read from each, the smallest first.
 *
 * @category constructors
 */
export const ascendingNumber = <A>(f: (value: A) => number): Order.Order<A> => Order.mapInput(Order.Number, f)

/**
 * Orders values by a string read from each, in code-unit order.
 *
 * @category constructors
 */
export const ascendingString = <A>(f: (value: A) => string): Order.Order<A> => Order.mapInput(Order.String, f)
