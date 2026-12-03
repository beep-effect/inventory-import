/**
 * Format row counts and describe each stage of an upload. Only estimates say “about”.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { wholeNumber } from "../Import/ImportWords.rules.ts"
import * as UploadState from "./Upload.state.ts"

/** A number with its noun: "1 row", "1,200 rows". */
export const count: {
  (noun: string): (n: number) => string
  (n: number, noun: string): string
} = dual(2, (n: number, noun: string): string => `${wholeNumber.format(n)} ${noun}${n === 1 ? "" : "s"}`)

/** Where an upload stands, in words and numbers: "Reading 12,400 of about 50,000 rows". */
export const line = (state: UploadState.UploadState): string => {
  const { done, total } = UploadState.progressOf({ state })
  return UploadState.UploadState.matchOrElse(
    state,
    {
      Reading: ({ rows }) =>
        O.match(total, {
          onNone: () => "Reading",
          onSome: (total) =>
            `Reading ${wholeNumber.format(done)} of ${UploadState.RowEstimate.guards.counted(rows) ? "" : "about "}${wholeNumber.format(total)} rows`
        }),
      Saving: ({ rows }) => `Saving ${wholeNumber.format(done)} of ${wholeNumber.format(rows)} rows`,
      Preparing: () => "Preparing the review",
      Cancelling: () => "Cancelling"
    },
    () => ""
  )
}
