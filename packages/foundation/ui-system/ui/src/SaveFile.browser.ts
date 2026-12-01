/**
 * A file handed to the person from the page: its text is made when they ask for it, never kept in a link while they
 * do not.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual, identity } from "effect/Function"
import * as Result from "effect/Result"

import { pageRuntime } from "@beep/browser/PageRuntime.runtime"

/**
 * Saves text as a CSV file from the browser, under the name given. The text is made by the caller at the press, so a
 * list of thousands of rows is written out once, when it is wanted.
 *
 * @example saveCsv("not-imported.csv", "Row,Reason\n12,Cost is missing\n")
 */
export const saveCsv: {
  (text: string): (fileName: string) => void
  (fileName: string, text: string): void
} = dual(2, (fileName: string, text: string): void => {
  const exit = pageRuntime().runSyncExit(
    Effect.acquireUseRelease(
      Effect.sync(() => URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }))),
      (url) =>
        Effect.sync(() => {
          const link = document.createElement("a")
          link.href = url
          link.download = fileName
          link.click()
        }),
      (url) => Effect.sync(() => URL.revokeObjectURL(url))
    )
  )
  // The run can only die (each step is Effect.sync): the browser's own error is thrown on to the caller as it was; an
  // interrupt has nothing to say.
  if (Exit.isFailure(exit)) exit.cause.pipe(Cause.findDefect, Result.flip, Result.getOrThrowWith(identity))
})
