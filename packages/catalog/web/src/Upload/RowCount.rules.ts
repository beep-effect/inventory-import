/**
 * The row counts the offline page says before a file has a review.
 *
 * @packageDocumentation
 */

import * as English from "@beep/locale/English"

import { RowCount, rowCountBook } from "./RowCount.catalog.ts"

const say = English.words.say(rowCountBook)

/**
 * Says how many rows a sheet holds.
 *
 * @category formatting
 */
export const sayRowsInSheet = (count: number): string => say(RowCount.cases.InSheet.make({ count }))

/**
 * Says how many rows are being saved on this device.
 *
 * @category formatting
 */
export const saySavingRows = (count: number): string => say(RowCount.cases.Saving.make({ count }))
