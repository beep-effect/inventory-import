/**
 * The stored actions a line of a press can carry, one list for each side: its confirm and its take-back. Every read
 * that looks for a press's line names one of them.
 *
 * **Details**
 *
 * A line with a fact stores the fact's tag as its action, and an older line without one stores its title. Both are
 * listed for each kind of line.
 *
 * **Gotchas**
 *
 * A take-back finished late is told only in `activity`: the check on `importLineRow.action` takes the first two of each
 * list and refuses the rest.
 *
 * @packageDocumentation
 */

/**
 * The stored actions of a confirm's own line. The later line that says an import cut off was finished is not one: it
 * tells of the same press a second time.
 *
 * @category constants
 */
export const confirmActions = ["Imported", "ImportedItems"] as const

/**
 * The stored actions of a take-back's line: written with the take-back, or in its place where it was finished late.
 *
 * @category constants
 */
export const takeBackActions = ["TookBack", "TookBackAnImport", "FinishedTakeBack", "FinishedACutOffTakeBack"] as const
