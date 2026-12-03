/**
 * The app's CLI's door: what a person types from the repository's root to reach its root command, and the example helpers bound
 * to it (`beep` forwards `bun run beep app` to it).
 *
 * @packageDocumentation
 */

import { examplesAt } from "@beep/cli-help/Mount"

/**
 * What a person types for The app's CLI's root from the repository's root.
 *
 * @category data
 */
export const door = "bun run beep app"

/**
 * `example` sets one example on a command, `examples` several; each line starts at `door`.
 *
 * @category combinators
 */
export const { example, examples } = examplesAt(door)
