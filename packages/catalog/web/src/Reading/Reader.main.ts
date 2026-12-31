/**
 * This worker runs the shared spreadsheet reader away from the page and returns the chunks the server will
 * stage. Keep it as a same-origin module emitted by the build so the page's content security policy permits it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Struct from "effect/Struct"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import { textSize } from "@inventory/catalog-domain/Staging/Pieces.rules"
import {
  stageTable,
  stagingProblem,
  stagingTextProblem,
  withoutRowLists
} from "@inventory/catalog-domain/Staging/Staging.rules"
import { fitsStored, uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
import { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"
import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { FileMoved } from "@inventory/client/File.browser"
import { Invariant } from "@inventory/kernel/Invariant"
import { stringify } from "@inventory/ui/Json.rules"

import { ReadMessage, crashedSentence, throttleProgress } from "./Reader.rules.ts"
import { readSpreadsheet } from "./SpreadsheetReader.rules.ts"
import { ReadRequest } from "./values/ReadRequest.value.ts"
import { ReaderCause } from "./values/ReaderCause.value.ts"
import { StagedRows } from "./values/StagedRows.value.ts"

const post = (message: ReadMessage) => self.postMessage(message)

/**
 * The reader failed: its whole cause crosses to the page, every reason with its stack, where it is written to the log
 * as one record by `startUpload`. A cause that would not encode crosses as none: the page still says the sentence.
 */
const crash = ({ cause, message }: { readonly message: string; readonly cause: Cause.Cause<unknown> }) =>
  post(
    ReadMessage.Crashed({
      message,
      cause: cause.pipe(ReaderCause.encodeOption, O.match({ onNone: () => [], onSome: identity }))
    })
  )

/** The file cannot be staged: its problem goes to the page as plain fields, with its workbook's sheets when known. */
const refuse = ({ problem: { kind, fileName, problem, todo }, sheets }: RefusedFile) =>
  post(
    ReadMessage.Refused({
      problem: { kind, fileName, problem, todo },
      ...O.match(sheets, { onNone: () => ({}), onSome: (sheets) => ({ sheets }) })
    })
  )

// Staging schemas have only named fields and array indexes. Report the schema path and issue, without input.
const stagingIssue = SchemaIssue.makeFormatterStandardSchemaV1({
  leafHook: (issue) => issue._tag,
  checkHook: (issue) => issue.filter.annotations?.expected
})
const encodingDefect = ({
  stage,
  error
}: {
  readonly stage: string
  readonly error: S.SchemaError
}): Effect.Effect<never> => {
  const reason = A.head(stagingIssue(error.issue).issues)
  const detail = O.match(reason, {
    onNone: () => "invalid encoded value",
    onSome: ({ message, path }) => {
      const field = O.map(O.fromUndefinedOr(path), (parts) =>
        A.join(
          A.map(parts, (part) => (P.isString(part) || P.isNumber(part) ? `${part}` : "?")),
          "."
        )
      )
      return O.match(field, { onNone: () => message, onSome: (at) => `${at}: ${message}` })
    }
  })
  return Effect.die(Invariant.make({ message: `Could not encode staged ${stage} (${detail})` }))
}

const encodedHead = (head: StagedHead): Effect.Effect<StagedHead.Encoded> =>
  StagedHead.encodeEffect(head).pipe(Effect.catch((error) => encodingDefect({ stage: "head", error })))

/** True when the head fits one stored value: the server refuses a longer one with the same words. */
const headFits = (head: StagedHead.Encoded): boolean => fitsStored(textSize(stringify(head)))

/** The head as it is sent: whole when it fits, else without the rows its notes name, which can be a whole sheet's. */
const sentHead = Effect.fnUntraced(function* (head: StagedHead): Effect.fn.Return<StagedHead.Encoded> {
  const whole = yield* encodedHead(head)
  if (headFits(whole)) return whole
  return yield* encodedHead(StagedHead.make(Struct.assign(head, { notes: withoutRowLists(head.notes) })))
})

/** The table read: refused, or its head and chunks posted to the page, in its schema's encoded form. */
const staged = Effect.fnUntraced(function* (table: SpreadsheetTable): Effect.fn.Return<void> {
  const workbook = SpreadsheetTable.Format.match({
    Xlsx: ({ chosen, sheets }) => O.some({ sheet: chosen.name, sheets }),
    Csv: () => O.none()
  })(table.format)
  const sheets = O.map(workbook, (read) => read.sheets)
  const sheet = O.map(workbook, (read) => read.sheet)
  const refused = (problem: FileProblem) => refuse(RefusedFile.make({ problem, sheets }))
  const problem = stagingProblem({
    fileName: table.fileName,
    sheet,
    rowCount: table.rows.length,
    columnCount: table.columns.length
  })
  if (O.isSome(problem)) return refused(problem.value)
  const tooLong = stagingTextProblem(table)
  if (O.isSome(tooLong)) return refused(tooLong.value)
  const { rows, ...stagedHead } = stageTable({ table })
  // Keep the staging refusals above ahead of encoding, as for the rows below.
  // The complete head crosses in its schema's encoded form, just as the rows do. Rows the reader made always encode:
  // a head or a row that does not is the reader's own failure, not the file's, and crashes with its stack.
  const head = yield* sentHead(StagedHead.make(stagedHead))
  const cut = yield* StagedRows.encodeEffect(rows).pipe(
    Effect.flatMap((wire) => uploadChunks({ rows: wire })),
    Effect.catch((error) => encodingDefect({ stage: "rows", error }))
  )
  // The server refuses a head or a single row over this size with the same words; saying it here sends nothing.
  if (!headFits(head)) {
    return refused(fileProblem.tooLong({ fileName: head.fileName, sheet, part: "Headings" }))
  }
  if (O.isNone(cut)) {
    return refused(fileProblem.tooLong({ fileName: head.fileName, sheet, part: "Cells" }))
  }
  const chunks = cut.value
  post(
    ReadMessage.Head({
      head,
      chunkSizes: A.map(chunks, (chunk) => chunk.length),
      workbook: SpreadsheetTable.Format.match({
        Xlsx: (format) => ({ sheets: format.sheets, chosen: format.chosen }),
        Csv: () => null
      })(table.format)
    })
  )
  A.forEach(chunks, (chunk, seq) => post(ReadMessage.Chunk({ seq, rows: chunk })))
  post(ReadMessage.Done())
})

/**
 * Reads the file and tells the page how it went. What is the file's (its problem, a move on disk) and a chunk of the
 * reader's code that did not load are each their own message; anything else is the reader's crash.
 */
const read = Effect.fnUntraced(function* ({ file, sheet }: ReadRequest): Effect.fn.Return<void> {
  const clock = yield* Clock.Clock
  yield* readSpreadsheet({
    file,
    sheet,
    onProgress: throttleProgress({ sample: () => clock.monotonicTimeNanosUnsafe(), post })
  }).pipe(
    Effect.flatMap(staged),
    Effect.catchTags({
      FileProblem: (problem) => Effect.sync(() => refuse(RefusedFile.make({ problem, sheets: O.none() }))),
      RefusedFile: (refused) => Effect.sync(() => refuse(refused)),
      FileMoved: (moved) =>
        Effect.sync(() =>
          moved.pipe(
            FileMoved.encodeOption,
            O.match({
              onNone: () => crash({ message: crashedSentence(file.name), cause: Cause.fail(moved) }),
              onSome: (error) => post(ReadMessage.Moved({ error }))
            })
          )
        ),
      ChunkNotLoaded: (missing) =>
        Effect.sync(() =>
          missing.pipe(
            ChunkNotLoaded.encodeOption,
            O.match({
              onNone: () => crash({ message: crashedSentence(file.name), cause: Cause.fail(missing) }),
              onSome: (error) => post(ReadMessage.Outdated({ error }))
            })
          )
        )
    })
  )
})

self.onmessage = (event: MessageEvent<unknown>) => {
  Effect.runFork(
    ReadRequest.decodeUnknownEffect(event.data).pipe(
      Effect.flatMap(read),
      Effect.catchCause((cause) =>
        Effect.sync(() =>
          crash({
            cause,
            message: O.match(ReadRequest.FileNameHint.decodeUnknownOption(event.data), {
              onNone: () => "We couldn’t open the selected file. Choose it again.",
              onSome: ({ file }) => crashedSentence(file.name)
            })
          })
        )
      )
    )
  )
}
