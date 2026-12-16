/**
 * How much of the person's notices this browser keeps. The rule this file protects: a tab that never comes back leaves
 * nothing behind for longer than these bounds.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"

/**
 * How long a record is kept for a tab that does not come back, and for how many tabs and imports of one member.
 *
 * @category constants
 */
export const keptFor = { age: Duration.days(30), tabs: 20, imports: 20 } as const
