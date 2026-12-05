/**
 * Defines the root invocation used in CLI help and binds the example formatters to it.
 *
 * **Details**
 *
 * decision: 2026-12-03-a-clis-help-is-read-through-a-shared-package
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
