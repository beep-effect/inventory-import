/**
 * Format row counts and describe each stage of an upload. Only estimates say “about”.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import * as UploadState from "./Upload.state.ts"

export const whole = new Intl.NumberFormat()
/** A number with its noun: "1 row", "1,200 rows". */
export const count: {
  (noun: string): (n: number) => string
  (n: number, noun: string): string
} = dual(2, (n: number, noun: string): string => `${whole.format(n)} ${noun}${n === 1 ? "" : "s"}`)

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
            `Reading ${whole.format(done)} of ${UploadState.RowEstimate.guards.counted(rows) ? "" : "about "}${whole.format(total)} rows`
        }),
      Saving: ({ rows }) => `Saving ${whole.format(done)} of ${whole.format(rows)} rows`,
      Preparing: () => "Preparing the review",
      Cancelling: () => "Cancelling"
    },
    () => ""
  )
}
