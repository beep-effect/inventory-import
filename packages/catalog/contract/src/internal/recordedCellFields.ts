/**
 * Source cells that a recorded row reason and a recorded proposal both quote.
 *
 * @packageDocumentation
 */

import type { CaseText } from "../Import/values/CellExcerpt.value.ts"
import { storedText } from "../Import/values/CellExcerpt.value.ts"

interface CitedCells {
  readonly _tag: string
  readonly cell?: CaseText
  readonly written?: CaseText
  readonly name?: CaseText
}

/**
 * Keep an excerpt of each cited cell present on this case. Cases without those fields gain none.
 *
 * @category converting
 */
export const recordedCellFields = (source: CitedCells) => ({
  ...("cell" in source ? { cell: storedText(source.cell) } : {}),
  ...("written" in source ? { written: storedText(source.written) } : {}),
  ...("name" in source ? { name: storedText(source.name) } : {})
})
