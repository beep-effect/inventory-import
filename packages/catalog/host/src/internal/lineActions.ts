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
 * The check on `importLineRow.action` takes every action listed here and the two of an import finished late. An action
 * added to a list needs a migration that widens the check.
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
 * The stored actions of the later line that says an import took longer than usual and has now finished.
 *
 * @category constants
 */
export const lateConfirmActions = ["FinishedImport", "FinishedACutOffImport"] as const

/**
 * The stored actions of a take-back's line: written with the take-back, or in its place where it was finished late.
 *
 * @category constants
 */
export const takeBackActions = ["TookBack", "TookBackAnImport", "FinishedTakeBack", "FinishedACutOffTakeBack"] as const
