/**
 * How long the worker waits before it asks the server again.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Num from "effect/Number"

/**
 * One second after the first failure, twice as long after each further one, and never more than a minute.
 *
 * @category combinators
 */
export const pause = (failures: number): Duration.Duration => Duration.seconds(Num.min(60, 2 ** Num.min(failures, 6)))
