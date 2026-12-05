/**
 * The words of a run's step status, read by a screen reader before each step's line.
 *
 * @packageDocumentation
 */

import type { RunStatus } from "./values/RunStatus.value.ts"

/**
 * What a step's status is called, in words, so it is read without its icon.
 *
 * @category constants
 */
export const statusWords: Readonly<Record<RunStatus, string>> = { Running: "Running", Done: "Done", Failed: "Failed" }
