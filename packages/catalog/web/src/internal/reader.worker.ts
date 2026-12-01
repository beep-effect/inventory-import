/**
 * This worker runs the shared spreadsheet reader away from the page and returns the chunks the server will
 * stage. Keep it as a same-origin module emitted by the build so the page's content security policy permits it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FiberSet from "effect/FiberSet"
import { identity } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { stageTable, stagingProblem } from "@inventory/catalog-domain/Staging/Staging.rules"
import { maxChunkChars, uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
import type { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"
import { ChunkNotLoaded } from "@inventory/client/Chunk"
import { FileMoved } from "@inventory/client/File"
import { stringify } from "@inventory/ui/Json"

import { ReadMessage, ReadRequest, ReaderCause } from "./protocol.ts"
import type { ReadProgress } from "./spreadsheet/read.ts"
import { readSpreadsheet } from "./spreadsheet/read.ts"

const post = (message: ReadMessage) => self.postMessage(message)

// An Option loses its prototype in the copy between threads (protocol.ts), so a chunk crosses in the form the wire
// carries, and the page decodes it with the same schema.
// Keep head-bound validation at its existing staging/server boundaries and preserve their refusal words.
const encodeHead = S.encodeOption(StagedHead, { disableChecks: true })
const encodeChunk = S.encodeOption(S.Array(StagedRow))

/** What the person reads when the reader itself failed: a sentence about the page, not a problem with the file. */
const crashedSentence = (fileName: string) =>
  `"${fileName}" could not be read. Try again, and reload the page if it keeps happening.`

const encodeCause = S.encodeOption(ReaderCause)
const encodeMoved = S.encodeOption(FileMoved)
const encodeOutdated = S.encodeOption(ChunkNotLoaded)

/**
 * The reader failed: its whole cause crosses to the page, every reason with its stack, where it is written to the log
 * as one record (Upload.atoms.ts). A cause that would not encode crosses as none: the page still says the sentence.
 */
const crash = ({ cause, fileName }: { readonly fileName: string; readonly cause: Cause.Cause<unknown> }) =>
  post(
    ReadMessage.Crashed({
      message: crashedSentence(fileName),
      cause: O.match(encodeCause(cause), { onNone: () => [], onSome: identity })
    })
  )

/** The file cannot be staged: its problem goes to the page as plain fields. */
const refuse = (problem: FileProblem) =>
  post(
    ReadMessage.Refused({
      problem: { kind: problem.kind, fileName: problem.fileName, problem: problem.problem, todo: problem.todo }
    })
  )

/** At most one progress message every 50 ms: the page redraws on each. */
const throttle = (send: (message: ReadMessage) => void) => {
  let last = -Infinity
  return (progress: ReadProgress) => {
    const now = performance.now()
    if (now - last < 50 && !progress.exact) return
    last = now
    send(ReadMessage.Progress(progress))
  }
}

/** The table read: refused, or its head and chunks posted to the page, in its schema's encoded form. */
const staged = Effect.fnUntraced(function* (table: SpreadsheetTable): Effect.fn.Return<void, Cause.NoSuchElementError> {
  const { rows, ...stagedHead } = stageTable({ table })
  const problem = stagingProblem({
    fileName: stagedHead.fileName,
    rowCount: rows.length,
    columnCount: stagedHead.columns.length
  })
  if (O.isSome(problem)) return refuse(problem.value)
  // Keep the staging refusals above ahead of encoding, as for chunks below.
  // The complete head crosses in its schema's encoded form, just as the chunks do. Rows the reader made always encode:
  // a head or a chunk that does not is the reader's own failure, not the file's, and crashes with its stack.
  const head = yield* encodeHead(StagedHead.make(stagedHead, { disableChecks: true })).pipe(Effect.fromOption)
  const chunks = yield* O.all(A.map(uploadChunks({ rows }), (chunk) => encodeChunk(chunk))).pipe(Effect.fromOption)
  // The server refuses a chunk or a head over this size with the same words; saying it here sends nothing.
  if (stringify(head).length > maxChunkChars) {
    return refuse(fileProblem.tooLong({ fileName: head.fileName, part: "headings" }))
  }
  if (A.some(chunks, (chunk) => stringify(chunk).length > maxChunkChars)) {
    return refuse(fileProblem.tooLong({ fileName: head.fileName, part: "cells" }))
  }
  post(
    ReadMessage.Head({
      head,
      chunkSizes: A.map(chunks, (chunk) => chunk.length),
      workbook: Match.valueTags(table.format, {
        xlsx: (format) => ({ sheets: format.sheets, chosen: format.chosen }),
        csv: () => null
      })
    })
  )
  A.forEach(chunks, (chunk, seq) => post(ReadMessage.Chunk({ seq, rows: chunk })))
  post(ReadMessage.Done())
}, Effect.orDie)

/**
 * Reads the file and tells the page how it went. What is the file's (its problem, a move on disk) and a chunk of the
 * reader's code that did not load are each their own message; anything else is the reader's crash.
 */
const read = ({ file, sheet }: ReadRequest) =>
  readSpreadsheet({ file, sheet, onProgress: throttle(post) }).pipe(
    Effect.flatMap(staged),
    Effect.catchTags({
      FileProblem: (problem) => Effect.sync(() => refuse(problem)),
      FileMoved: (moved) =>
        Effect.sync(() =>
          O.match(encodeMoved(moved), {
            onNone: () => crash({ fileName: file.name, cause: Cause.fail(moved) }),
            onSome: (error) => post(ReadMessage.Moved({ error }))
          })
        ),
      ChunkNotLoaded: (missing) =>
        Effect.sync(() =>
          O.match(encodeOutdated(missing), {
            onNone: () => crash({ fileName: file.name, cause: Cause.fail(missing) }),
            onSome: (error) => post(ReadMessage.Outdated({ error }))
          })
        )
    })
  )

/**
 * The worker's one main. It captures its services once (`FiberSet.makeRuntime`, as Effect's own worker runner does) and
 * runs each request the page posts on them, so a read is a fiber of this main, not a fork of Effect's default runtime.
 * The page ends the worker when its stream closes, so the main lives as long as the worker does.
 */
const main = Effect.scoped(
  Effect.gen(function* () {
    const run = yield* FiberSet.makeRuntime()
    self.onmessage = (event: MessageEvent<ReadRequest.Encoded>) => {
      // The reader itself broke (not the file): its whole cause goes to the page, which records it once.
      run(
        S.decodeEffect(ReadRequest)(event.data).pipe(
          Effect.flatMap(read),
          Effect.catchCause((cause) => Effect.sync(() => crash({ fileName: event.data.file.name, cause })))
        )
      )
    }
    return yield* Effect.never
  })
)

Effect.runFork(main)
