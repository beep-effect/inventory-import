/**
 * The ontology's CLI's door: what a person types from the repository's root to reach its root command, and the example helper bound
 * to it (`beep` forwards `bun run beep ontology` to it).
 *
 * @packageDocumentation
 */

import { examplesAt } from "@beep/cli-help/Mount"

/**
 * What a person types for The ontology's CLI's root from the repository's root.
 *
 * @category constants
 */
export const door = "bun run beep ontology"

/**
 * Sets a command example whose invocation starts at `door`.
 *
 * @category combinators
 */
export const { example } = examplesAt(door)
