/**
 * This adapter supplies the page count the vendored table hook expects. Give it zero until the server
 * supplies a count.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

/**
 * The vendored table hook requires a numeric page count before the first server answer.
 *
 * @category constants
 */
export const VendoredTable = { pageCount: (count: O.Option<number>): number => O.getOrElse(count, () => 0) }
