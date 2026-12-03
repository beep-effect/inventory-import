/**
 * What the upload screen and its reader worker say to each other, and the sentences each says when the reader fails.
 * Requests cross in the schema's encoded form and are decoded by the worker (`values/ReadRequest.value.ts`). Heads and
 * chunks are likewise encoded before the clone and decoded by the page. Both sides are built together; native File
 * values cross through the browser's structured-clone API.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"

import type { ReadProgress } from "./SpreadsheetReader.rules.ts"
import type { ReaderProgress } from "./values/ReaderProgress.value.ts"
import type { StagedRows } from "./values/StagedRows.value.ts"
import type { ReaderWorkbook } from "./values/WorkbookDetails.value.ts"

/**
 * What the reader tells the page, in this order: `Progress` any number of times, then either `Refused` (the file
 * cannot be staged), `Moved` (the file changed on disk after it was chosen), `Outdated` (a chunk of the reader's code
 * did not load: a newer version is out), `Crashed` (the reader itself failed), or `Head`, every `Chunk` in order, and
 * `Done`.
 */
export type ReadMessage = Data.TaggedEnum<{
  readonly Progress: ReaderProgress.Encoded
  readonly Head: {
    /** The head as plain fields: an `Option` does not survive the copy between threads, so the sheet is its name or null. */
    readonly head: StagedHead.Encoded
    /** Rows in each chunk that follows, in order: what the server is told to expect. */
    readonly chunkSizes: ReadonlyArray<number>
    /** Every sheet of a workbook and the one that was read, so the person can pick another; null for a CSV. */
    readonly workbook: ReaderWorkbook.Encoded
  }
  /** The rows in the form the wire carries them: a cell's `shown` is an `Option`, which does not survive the copy. */
  readonly Chunk: { readonly seq: number; readonly rows: StagedRows.Encoded }
  readonly Done: {}
  /** The file's problem as its plain fields: a class does not survive the copy between threads. */
  readonly Refused: { readonly problem: Pick<FileProblem, "kind" | "fileName" | "problem" | "todo"> }
  /** The chosen file could not be read any more, in its schema's encoded form. */
  readonly Moved: { readonly error: FileMoved.Encoded }
  /** A chunk of the reader's code did not load, in its schema's encoded form. */
  readonly Outdated: { readonly error: ChunkNotLoaded.Encoded }
  /** The reader itself failed: `message` for the person, `cause` (`ReaderCause`'s encoded form) for the log. */
  readonly Crashed: { readonly message: string; readonly cause: S.Json }
}>

/**
 * The messages' constructors, matcher (`ReadMessage.$match`) and guards. The reader builds each message with its
 * constructor; what crosses the threads is a structured clone of its fields, which `$match` reads as it reads the value.
 */
export const ReadMessage = Data.taggedEnum<ReadMessage>()

/**
 * The reader's last word: the file is read (`Done`), cannot be staged (`Refused`), moved on disk (`Moved`), the
 * reader's code did not load (`Outdated`), or the reader failed (`Crashed`).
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
const progressWindow = Duration.toNanosUnsafe(Duration.millis(50))

/**
 * How the worker reports progress: at once, then at most once every 50 ms by the clock `sample` reads, and whenever
 * the count is exact. `post` sends a message to the page (the worker's own `self.postMessage`).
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
    if (!progress.exact && O.exists(last, (previous) => now - previous < progressWindow)) return
    last = O.some(now)
    post(ReadMessage.Progress(progress))
  }
}

/** What the person reads when the reader itself failed: a sentence about the page, not a problem with the file. */
export const crashedSentence = (fileName: string) =>
  `"${fileName}" could not be read. Try again, and reload the page if it keeps happening.`

/**
 * What the person reads when the worker itself stopped, seen from the page (`worker.onerror`): a sentence about the
 * page, not a problem with the file.
 */
export const stoppedSentence = (fileName: string) =>
  `"${fileName}" could not be read. Reload the page and choose it again.`
