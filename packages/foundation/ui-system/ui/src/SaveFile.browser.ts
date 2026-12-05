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

import { pageRuntime } from "@beep/browser/PageRuntime"

/**
 * Saves text as a CSV file from the browser, under the name given. The text is made by the caller at the press, so a
 * list of thousands of rows is written out once, when it is wanted.
 *
 * @category programs
 */
export const saveCsv: {
  /**
   * Data-last: supply the CSV text before choosing its download name.
   *
   * **Example** (Naming the download when the person presses Save)
   *
   * ```ts
   * import { onTestFinished, vi } from "vitest"
   * import { saveCsv } from "@inventory/ui/SaveFile.browser"
   *
   * const link = { href: "", download: "", click: vi.fn() }
   * vi.stubGlobal("document", { createElement: () => link })
   * onTestFinished(() => { vi.unstubAllGlobals() })
   * const save = saveCsv("Row,Reason\n12,Cost is missing\n")
   * save("not-imported.csv")
   * link.download
   * // => "not-imported.csv"
   * link.click.mock.calls.length
   * // => 1
   * ```
   */
  (text: string): (fileName: string) => void
  /**
   * Data-first: save the supplied text under the given name.
   *
   * **Example** (Releasing the file URL after the download starts)
   *
   * ```ts
   * import { onTestFinished, vi } from "vitest"
   * import { saveCsv } from "@inventory/ui/SaveFile.browser"
   *
   * const events: Array<string> = []
   * vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:rows")
   * vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => { events.push(url) })
   * vi.stubGlobal("document", { createElement: () => ({ click: () => events.push("clicked") }) })
   * onTestFinished(() => {
   *   vi.restoreAllMocks()
   *   vi.unstubAllGlobals()
   * })
   * saveCsv("not-imported.csv", "Row,Reason\n12,Cost is missing\n")
   * events
   * // => ["clicked", "blob:rows"]
   * ```
   */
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
