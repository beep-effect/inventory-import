/**
 * beep's door: what a person types from the repository's root to reach its root command, and the example helpers bound
 * to it (explorations/ideal-architecture/decisions/2026-12-03-a-clis-help-is-read-through-a-shared-package.md).
 *
 * @packageDocumentation
 */

import { examplesAt } from "@beep/cli-help/Mount"

/**
 * What a person types for beep's root from the repository's root.
 *
 * @category constants
 */
export const door = "bun run beep"

/**
 * `example` sets one example on a command, `examples` several; each line starts at `door`.
 *
 * @category combinators
 */
export const { example, examples } = examplesAt(door)
