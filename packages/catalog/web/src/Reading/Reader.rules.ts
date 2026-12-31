/**
 * What the upload screen and its reader worker say to each other, and the sentences each says when the reader fails.
 * Requests cross in the schema's encoded form and are decoded by the worker with `ReadRequest`. Heads and
 * chunks are likewise encoded before the clone and decoded by the page. Both sides are built together; native File
 * values cross through the browser's structured-clone API.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"

import type { ReadProgress } from "./SpreadsheetReader.rules.ts"
import type { ReaderReply } from "./values/ReaderReply.value.ts"

export type ReadMessage = ReaderReply

/**
 * The messages' constructors, matcher (`ReadMessage.$match`) and guards. The reader builds each message with its
 * constructor; what crosses the threads is a structured clone of its fields, which `$match` reads as it reads the value.
 *
 * **Details**
 *
 * What the reader tells the page, in this order: `Progress` any number of times, then either `Refused` (the file
 * cannot be staged), `Moved` (the file changed on disk after it was chosen), `Outdated` (a chunk of the reader's code
 * did not load: a newer version is out), `Crashed` (the reader itself failed), or `Head`, every `Chunk` in order, and
 * `Done`.
 *
 * @category constants
 */
export const ReadMessage = Data.taggedEnum<ReadMessage>()

/**
 * The refusal as the page holds it: the problem, and the sheets of its workbook where the reader listed them.
 *
 * @category constructors
 */
export const refusedFileOf = (
  refusal: Pick<Extract<ReadMessage, { readonly _tag: "Refused" }>, "problem" | "sheets">
): RefusedFile =>
  RefusedFile.make({
    problem: FileProblem.make(refusal.problem),
    sheets: O.map(
      O.fromUndefinedOr(refusal.sheets),
      A.map((sheet) => SheetSummary.make(sheet))
    )
  })

/**
 * The reader's last word: the file is read (`Done`), cannot be staged (`Refused`), moved on disk (`Moved`), the
 * reader's code did not load (`Outdated`), or the reader failed (`Crashed`).
 *
 * @category predicates
 */
export const isLast = (message: ReadMessage): boolean =>
  ReadMessage.$match(message, {
    Progress: () => false,
    Head: () => false,
    Chunk: () => false,
    Done: () => true,
    Refused: () => true,
    Moved: () => true,
    Outdated: () => true,
    Crashed: () => true
  })

/** At most one progress message every 50 ms: the page redraws on each. */
const progressWindow = Duration.millis(50)

/**
 * How the worker reports progress: at once, then at most once every 50 ms by the clock `sample` reads, and whenever
 * the count is exact. `post` sends a message to the page (the worker's own `self.postMessage`).
 *
 * @category combinators
 */
export const throttleProgress = ({
  post,
  sample
}: {
  readonly sample: () => bigint
  readonly post: (message: ReadMessage) => void
}) => {
  let last = O.none<bigint>()
  return (progress: ReadProgress) => {
    const now = sample()
    if (
      !progress.exact &&
      O.exists(last, (previous) => Duration.isLessThan(Duration.nanos(now - previous), progressWindow))
    )
      return
    last = O.some(now)
    post(ReadMessage.Progress(progress))
  }
}

/**
 * What the person reads when the reader itself failed: a sentence about the page, not a problem with the file.
 *
 * @category formatting
 */
export const crashedSentence = (fileName: string) =>
  `"${fileName}" could not be read. Try again, and reload the page if it keeps happening.`

/**
 * What the person reads when the worker itself stopped, seen from the page (`worker.onerror`): a sentence about the
 * page, not a problem with the file.
 *
 * @category formatting
 */
export const stoppedSentence = (fileName: string) =>
  `"${fileName}" could not be read. Reload the page and choose it again.`
