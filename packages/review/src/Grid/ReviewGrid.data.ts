/**
 * The grid's own Reason column. Moved from `ReviewGrid.atoms.ts`.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"

import { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"

/**
 * The region's own Reason column: the sentence behind each row that needs the person or cannot be fixed here, with or
 * without a fix. A `Fill` column, cut to one line with the whole sentence one hover, focus or tap away.
 *
 * @category constants
 */
export const reasonColumn: ReviewColumn = ReviewColumn.make({
  display: identity,
  id: "review:reason",
  label: "Reason",
  size: "Fill",
  width: O.some(240)
})
