/**
 * The review region's choice key for a stored item that differs.
 *
 * @packageDocumentation
 */

/**
 * The column the region records "keep the stored item" or "replace it" under. It is no field of an item: the region
 * knows a choice only as the person's own value for a column, and the server keeps this one apart from the typed
 * values (`RowDecision.stored`). `toServerDecisions` and `toRegionDecisions` carry it across.
 *
 * @category constants
 */
export const storedChoice = "storedItem"
