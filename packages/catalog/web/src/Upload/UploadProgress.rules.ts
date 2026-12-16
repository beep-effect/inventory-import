/**
 * Format row counts and describe each stage of an upload. Only estimates say “about”.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { wholeNumber } from "../Import/ImportWords.rules.ts"
import { progressOf } from "./Upload.rules.ts"
import * as UploadState from "./Upload.state.ts"
import { RowEstimate } from "./values/RowEstimate.value.ts"

/**
 * A number with its noun: "1 row", "1,200 rows".
 *
 * @category formatting
 */
export const count: {
  /**
   * Data-last. Grouping thousands in the row total.
   *
   * **Example** (Grouping thousands in the row total)
   *
   * ```ts
   * import { count } from "@inventory/catalog-web/Upload/UploadProgress.rules"
   *
   * count("row")(1200) // => "1,200 rows"
   * ```
   */
  (noun: string): (n: number) => string
  /**
   * Data-first. Naming a single row.
   *
   * **Example** (Naming a single row)
   *
   * ```ts
   * import { count } from "@inventory/catalog-web/Upload/UploadProgress.rules"
   *
   * count(1, "row") // => "1 row"
   * ```
   */
  (n: number, noun: string): string
} = dual(2, (n: number, noun: string): string => `${wholeNumber.format(n)} ${noun}${n === 1 ? "" : "s"}`)

/**
 * Where an upload stands, in words and numbers: "Reading 12,400 of about 50,000 rows".
 *
 * @category formatting
 */
export const line = (state: UploadState.State): string => {
  const { done, total } = progressOf({ state })
  return UploadState.State.matchOrElse(
    state,
    {
      Reading: ({ rows }) =>
        O.match(total, {
          onNone: () => "Reading",
          onSome: (total) =>
            `Reading ${wholeNumber.format(done)} of ${RowEstimate.guards.Counted(rows) ? "" : "about "}${wholeNumber.format(total)} rows`
        }),
      Saving: ({ rows }) => `Saving ${wholeNumber.format(done)} of ${wholeNumber.format(rows)} rows`,
      Preparing: () => "Preparing the review",
      Cancelling: () => "Cancelling"
    },
    () => ""
  )
}
