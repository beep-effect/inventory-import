/**
 * Moving, pinning and sizing a column in words: the resize handle's name and value, the View list's reorder handle.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Str from "effect/String"

import { formatWhole } from "./CellFormat.rules.ts"
import { columnWords } from "./ColumnWords.data.ts"

const sentence = (parts: ReadonlyArray<string>): string => A.join(A.filter(parts, Str.isNonEmpty), " ")

/**
 * The resize handle's name: "Resize Unit cost".
 *
 * @category rules
 */
export const resizeSentence = (label: string): string =>
  sentence([columnWords.resize.before, label, columnWords.resize.after])

/**
 * A column's width as the resize handle says it: "104 pixels", "1 pixel".
 *
 * @category rules
 */
export const widthSentence = (pixels: number): string =>
  `${formatWhole(pixels)} ${pixels === 1 ? columnWords.pixels.one : columnWords.pixels.many}`

/**
 * The View list's reorder handle's name: "Reorder Tags column".
 *
 * @category rules
 */
export const reorderSentence = (label: string): string =>
  sentence([columnWords.reorder.before, label, columnWords.reorder.after])
