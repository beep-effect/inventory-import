/**
 * The review region's key and button labels for a stored item that differs.
 *
 * @packageDocumentation
 */

import type { StoredAnswer } from "./values/StoredAnswer.value.ts"

/**
 * The column the region records "keep the stored item" or "replace it" under. It is no field of an item: the region
 * knows a choice only as the person's own value for a column, and the server keeps this one apart from the typed
 * values (`RowDecision.stored`). `toServerDecisions` and `toRegionDecisions` carry it across.
 */
export const storedChoice = "storedItem"

// Read by any choice's value (`Problem.choices`), so keyed by text; each answer has its words.
export const storedWords: Readonly<Record<string, string>> = {
  Keep: "Keep the stored item",
  Replace: "Replace it with this row"
} satisfies Record<StoredAnswer, string>
