/**
 * Collect the spreadsheet worker's checked pieces for one private CSV. No staging requests leave the page.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Stream from "effect/Stream"

import { UploadChunk, UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"

import { reader } from "./Reader.browser.ts"
import { ReadMessage } from "./Reader.rules.ts"
import type { ReadProgress } from "./SpreadsheetReader.rules.ts"
import { ReadRequest } from "./values/ReadRequest.value.ts"
import { StagedRows } from "./values/StagedRows.value.ts"

/**
 * Read only a complete, ordered CSV. Check the format the worker actually found even for a .csv name.
 *
 * @category constructors
 */
export const readLocalCsv = Effect.fn("LocalCsv.read")(function* (input: {
  readonly file: File
  readonly key: string
  readonly onProgress: (progress: ReadProgress) => void
}): Effect.fn.Return<{ readonly start: UploadStart; readonly chunks: ReadonlyArray<UploadChunk> }, FileProblem> {
  const { file, key, onProgress } = input
  const fileName = file.name
  const csvOnly = FileProblem.make({
    kind: "WrongType",
    fileName,
    problem: "Offline review reads CSV files only.",
    todo: "Save the sheet as a .csv file and choose it again."
  })
  if (!/\.csv$/iu.test(fileName)) return yield* Effect.fail(csvOnly)
  const incomplete = FileProblem.make({
    kind: "Incomplete",
    fileName,
    problem: "The file reader did not return a complete CSV.",
    todo: "Choose the file again."
  })
  const chunks: Array<UploadChunk> = []
  let sizes: ReadonlyArray<number> = []
  let start = O.none<UploadStart>()
  let done = false
  const handle = ReadMessage.$match({
    Progress: (message) => Effect.sync(() => onProgress(message)),
    Head: Effect.fnUntraced(function* (message): Effect.fn.Return<void, FileProblem> {
      if (P.isNotNull(message.workbook) || P.isNotNull(message.head.sheet)) return yield* Effect.fail(csvOnly)
      if (O.isSome(start)) return yield* Effect.fail(incomplete)
      sizes = message.chunkSizes
      const decoded = yield* UploadStart.decodeEffect({
        key,
        head: message.head,
        rowCount: Num.sumAll(sizes),
        chunkCount: sizes.length
      }).pipe(Effect.mapError(() => incomplete))
      start = O.some(decoded)
    }),
    Chunk: Effect.fnUntraced(function* (message): Effect.fn.Return<void, FileProblem> {
      if (message.seq !== chunks.length || sizes[message.seq] !== message.rows.length)
        return yield* Effect.fail(incomplete)
      const rows = yield* StagedRows.decodeEffect(message.rows).pipe(Effect.mapError(() => incomplete))
      const chunk = yield* UploadChunk.makeEffect({ seq: message.seq, rows }).pipe(Effect.mapError(() => incomplete))
      chunks.push(chunk)
    }),
    Done: () =>
      Effect.sync(() => {
        done = true
      }),
    Refused: ({ problem }) => Effect.fail(FileProblem.make(problem)),
    Moved: () =>
      Effect.fail(
        FileProblem.make({
          kind: "Unreadable",
          fileName,
          problem: "The file changed while it was being read.",
          todo: "Choose the file again."
        })
      ),
    Crashed: ({ message }) =>
      Effect.fail(FileProblem.make({ kind: "Unreadable", fileName, problem: message, todo: "Choose the CSV again." })),
    Outdated: () =>
      Effect.fail(
        FileProblem.make({
          kind: "Unreadable",
          fileName,
          problem: "The file reader could not load.",
          todo: "Reconnect and prepare offline access again."
        })
      )
  })
  yield* reader(ReadRequest.make({ file, sheet: O.none() })).pipe(Stream.runForEach(handle))
  if (!done || O.isNone(start) || chunks.length !== sizes.length) return yield* Effect.fail(incomplete)
  return { start: start.value, chunks }
})
