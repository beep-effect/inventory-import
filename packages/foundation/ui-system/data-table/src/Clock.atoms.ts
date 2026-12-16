/**
 * The table's clock: the one place the table reads the time, for the words a relative time is drawn in ("in 2 hours",
 * "yesterday"). It reads the time again each minute, so those words stay current on a page left open, and a test
 * fakes it by giving a registry its value.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Atom from "effect/reactivity/Atom"

/**
 * The time now, read again each minute and kept while the page is. A cell is drawn at its moment; until the first
 * reading answers, a screen draws as it does while its rows load, never at a made-up time.
 *
 * **Example** (A registry given the moment reads it back)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import * as AsyncResult from "effect/reactivity/AsyncResult"
 * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
 * import { clock } from "@inventory/data-table/Clock.atoms"
 *
 * const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
 * const registry = AtomRegistry.make({ initialValues: [[clock, AsyncResult.success(now)]] })
 * registry.get(clock).pipe(AsyncResult.value, O.map(DateTime.toEpochMillis)) // => O.some(1704362400000)
 * ```
 *
 * @category constants
 */
export const clock = Atom.make(DateTime.now).pipe(Atom.withRefresh(Duration.minutes(1)), Atom.keepAlive)
