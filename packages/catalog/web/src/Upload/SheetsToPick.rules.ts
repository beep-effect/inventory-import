/**
 * The question of which sheet of a workbook to read: when it is asked, and its words. The upload step and the offline
 * page both ask it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"

/**
 * The heading over the sheets to choose from.
 *
 * @category constants
 */
export const whichSheetHeading = "Which sheet has your items?"

/**
 * The sheets one can be chosen from: those with rows. None where fewer than two have any, as there is no other to read.
 *
 * @category getters
 */
export const sheetsToPick = (sheets: ReadonlyArray<SheetSummary>): O.Option<ReadonlyArray<SheetSummary>> =>
  O.some(A.filter(sheets, ({ rowCount }) => rowCount > 0)).pipe(O.filter((held) => held.length > 1))
