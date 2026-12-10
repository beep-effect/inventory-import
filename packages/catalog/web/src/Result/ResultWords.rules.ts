/**
 * The Result step's words that depend on what it says: a count's words that agree with the number ("it was" or "they
 * were", "1 row" or "3 rows"), and what the step says while the confirm's items are being written, with no count.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"

import { when } from "@inventory/ui/Dates.rules"

/**
 * "it was" for one item, "they were" for any other count.
 *
 * @category formatting
 */
export const theyWere = (n: number) => (n === 1 ? "it was" : "they were")

/**
 * A row count with its noun: "1 row", "3 rows".
 *
 * @category formatting
 */
export const rowCount = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`

/**
 * The title of the Result step while the confirm's items are being written.
 *
 * @category constants
 */
export const writingTitle = "Writing your items"

/**
 * Who confirmed and when, under the title while the items are being written: "Dana Whitfield · 19 Nov 2026, 05:06".
 *
 * @category formatting
 */
export const writingLine = (confirmed: { readonly importedBy: string; readonly importedAt: DateTime.Utc }): string =>
  `${confirmed.importedBy} · ${when(confirmed.importedAt)}`

/**
 * What the step says while the items are being written: no count until every one is stored.
 *
 * @category formatting
 */
export const writingSentence = (fileName: string): string =>
  `The items from ${fileName} are being written. The counts show here once every one is stored. Nothing is lost if you leave this page.`
