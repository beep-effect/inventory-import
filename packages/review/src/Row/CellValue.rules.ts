/**
 * The face of a column's values: a code in the monospace face, anything else in the text's.
 *
 * @packageDocumentation
 */

import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"

/**
 * The class for a column's values: the monospace face for a code (`code` on the column), whose 0 and O, and 1, l and
 * I, cannot be confused; nothing for anything else. The one place a code gets its face.
 *
 * @category getters
 */
export const codeFace = (column: ReviewColumn | undefined): string | undefined =>
  column?.code === true ? "font-mono" : undefined
