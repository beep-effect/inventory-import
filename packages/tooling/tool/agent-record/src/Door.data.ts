/**
 * The door to the agent record's CLI: `bun run beep agents`, which hands every word after `agents` to this package's
 * entry. Every example of its commands is written from that door.
 *
 * @packageDocumentation
 */

import { examplesAt } from "@beep/cli-help/Mount"

/**
 * The words a person types to reach this CLI.
 *
 * @category constants
 */
export const door = "bun run beep agents"

/**
 * Add one or several examples with the same invocation prefix.
 *
 * @category constructors
 */
export const { example, examples } = examplesAt(door)
