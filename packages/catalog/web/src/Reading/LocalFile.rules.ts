/**
 * Read a chosen CSV or workbook on the device with the online import's reader. The pieces stay in the page: nothing
 * is sent.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"

import { reader } from "./Reader.browser.ts"
import { ReadMessage } from "./Reader.rules.ts"
import type { ReadProgress } from "./SpreadsheetReader.rules.ts"
import { LocalFile } from "./values/LocalFile.value.ts"
import { ReadRequest } from "./values/ReadRequest.value.ts"

type Message<Tag extends ReadMessage["_tag"]> = Extract<ReadMessage, { readonly _tag: Tag }>

/** What the worker has said of the file so far. */
interface Received {
  readonly head: O.Option<Message<"Head">>
  readonly chunks: ReadonlyArray<Message<"Chunk">>
  readonly done: boolean
}
const nothingYet = (): Received => ({ head: O.none(), chunks: [], done: false })

/** Whether a piece has the rows its head announced for its place. The order of the pieces is `LocalFile`'s to check. */
const isAnnounced = ({ received, piece }: { readonly received: Received; readonly piece: Message<"Chunk"> }): boolean =>
  O.exists(received.head, ({ chunkSizes }) => chunkSizes[piece.seq] === piece.rows.length)

/** The sheets as the worker's copy carries them, each a sheet of the list again. */
const listed = (sheets: O.Option<ReadonlyArray<SheetSummary.Encoded>>): RefusedFile["sheets"] =>
  O.map(
    sheets,
    A.map((sheet) => SheetSummary.make(sheet))
  )

/** The asked sheet where the workbook lists its sheets and that one is not among them. */
const missingFrom = (input: {
  readonly sheet: O.Option<string>
  readonly sheets: RefusedFile["sheets"]
}): O.Option<string> =>
  O.filter(input.sheet, (asked) => O.exists(input.sheets, (all) => !A.some(all, ({ name }) => name === asked)))

/**
 * Reads a file into the pieces an upload would send, or fails with the reason the online import gives, and with the
 * sheets of a workbook when they are known.
 *
 * **When to use**
 *
 * Read a workbook without a sheet first: the value lists every sheet with its row count, and the sheet it read is the
 * one to suggest. Read again with the name of the sheet the person picks.
 *
 * **Details**
 *
 * The format is the one the bytes hold, whatever the file is called. A sheet the workbook does not have is refused,
 * never replaced by another.
 *
 * **Gotchas**
 *
 * A refused sheet refuses the read, even when another sheet could be imported: the refusal's `sheets` lists them all.
 *
 * @category programs
 */
export const readLocalFile = Effect.fn("LocalFile.read")(function* (input: {
  readonly file: File
  readonly sheet: O.Option<string>
  readonly key: UploadKey
  readonly onProgress: (progress: ReadProgress) => void
}): Effect.fn.Return<LocalFile, RefusedFile> {
  const { file, key, onProgress, sheet } = input
  const fileName = file.name
  const unreadable = (said: Pick<FileProblem, "problem" | "todo"> & Pick<RefusedFile, "sheets">) =>
    Effect.fail(
      RefusedFile.make({
        problem: FileProblem.make({ kind: "Unreadable", fileName, problem: said.problem, todo: said.todo }),
        sheets: said.sheets
      })
    )
  const todo = "Choose the file again."
  const lacksSheet = (input: { readonly name: string; readonly sheets: RefusedFile["sheets"] }) =>
    unreadable({ problem: `"${fileName}" has no sheet named "${input.name}".`, todo, sheets: input.sheets })
  const incomplete = RefusedFile.make({
    problem: FileProblem.make({
      kind: "Incomplete",
      fileName,
      problem: `"${fileName}" was not read completely.`,
      todo
    }),
    sheets: O.none()
  })
  const { chunks, done, head } = yield* reader(ReadRequest.make({ file, sheet })).pipe(
    Stream.runFoldEffect(nothingYet, (received, message) =>
      ReadMessage.$match(message, {
        Progress: (progress) =>
          Effect.as(
            Effect.sync(() => onProgress(progress)),
            received
          ),
        Head: (head): Effect.Effect<Received, RefusedFile> =>
          O.isSome(received.head) ? Effect.fail(incomplete) : Effect.succeed({ ...received, head: O.some(head) }),
        Chunk: (piece): Effect.Effect<Received, RefusedFile> =>
          isAnnounced({ received, piece })
            ? Effect.succeed({ ...received, chunks: A.append(received.chunks, piece) })
            : Effect.fail(incomplete),
        Done: () => Effect.succeed({ ...received, done: true }),
        Refused: (refusal) => {
          const problem = FileProblem.make(refusal.problem)
          const sheets = listed(O.fromUndefinedOr(refusal.sheets))
          // The reader turns to another sheet where the asked one is not there, and may refuse that one.
          return O.match(missingFrom({ sheet, sheets }), {
            onNone: () => Effect.fail(RefusedFile.make({ problem, sheets })),
            onSome: (name) => lacksSheet({ name, sheets })
          })
        },
        Moved: () => unreadable({ problem: "The file changed while it was being read.", todo, sheets: O.none() }),
        Crashed: ({ message }) => unreadable({ problem: message, todo, sheets: O.none() }),
        // Only a file of the prepared app that is not there: a damaged workbook is `Refused`.
        Outdated: () =>
          unreadable({
            problem: "The file reader could not load.",
            todo: "Reconnect and prepare offline access again.",
            sheets: O.none()
          })
      })
    )
  )
  if (!done || O.isNone(head)) return yield* Effect.fail(incomplete)
  const read = head.value
  if (O.isSome(sheet) && read.head.sheet !== sheet.value)
    return yield* lacksSheet({
      name: sheet.value,
      sheets: O.fromNullishOr(read.workbook).pipe(
        O.map((workbook) => workbook.sheets),
        listed
      )
    })
  return yield* LocalFile.decodeEffect({
    start: {
      key,
      head: read.head,
      rowCount: Num.sumAll(read.chunkSizes),
      chunkCount: read.chunkSizes.length
    },
    chunks: A.map(chunks, ({ seq, rows }) => ({ seq, rows })),
    workbook: read.workbook
  }).pipe(Effect.mapError(() => incomplete))
})
