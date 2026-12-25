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

/**
 * What the step says of an import whose items are in and that our own write keeps from being taken back.
 *
 * @category formatting
 */
// decision: 2026-12-25-an-import-unfinished-for-an-hour-says-it-cannot-be-taken-back-yet
export const notTakenBackYetSentence = (fileName: string): string =>
  `The items from ${fileName} are in. Taking this import back is not possible yet because of a problem on our side that we are working on.`

/**
 * Explain the refusal without exposing server details or blaming a saved item for a network problem.
 *
 * @category formatting
 */
export const purchasingProblem = (status: number): string => {
  if (status === 401) return "Sign in again, then open Purchasing from this import."
  if (status === 403) return "Open the sample in a workspace where you can edit items."
  if (status === 409) return "Refresh the result and check that the three sample items are unchanged."
  if (status === 429) return "Too many attempts. Wait a minute before opening Purchasing again."
  return "Purchasing could not open. Try again in a minute."
}
