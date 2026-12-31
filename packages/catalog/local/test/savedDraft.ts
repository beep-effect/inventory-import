/**
 * One private file with an unsent edit, made by the same commands as the page sends.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { Database, DatabaseFailure } from "@beep/pglite/Database"

import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import type { Draft } from "@inventory/catalog-local/Draft"
import { Change, Command, Enrollment, Request, Source } from "@inventory/catalog-local/Draft"

import type { Outcome } from "../src/internal/draftStore.ts"
import { execute } from "../src/internal/draftStore.ts"

export const enrollment = Enrollment.make({ scope: Str.repeat("a", 64), grant: SecureRandom.uuidV4Unsafe() })

/** The file's id on the device. */
export const draftId = SecureRandom.uuidV4Unsafe()
const tab = SecureRandom.uuidV4Unsafe()
const owner = SecureRandom.uuidV4Unsafe()
const labels = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand"]
const start = {
  key: SecureRandom.uuidV4Unsafe(),
  head: {
    fileName: "test.csv",
    kind: "Csv",
    sheet: null,
    headerRowNumber: 1,
    columns: A.map(labels, (label, index) => ({ index, label, letter: String.fromCharCode(65 + index) })),
    notes: []
  },
  rowCount: 1,
  chunkCount: 1
} satisfies Source.Encoded["start"]
const cells = A.map(["SHH-9574", "Oak", "packaging", "EA", "12.33", "3845"], (text) => ({ text }))
const chunks = [{ seq: 0, rows: [{ rowNumber: 2, cells }] }]

/** Sends one command to the draft's store with an open permission. */
export const runDraft = (command: Request["command"]): Effect.Effect<Outcome, DatabaseFailure, Database> =>
  execute({
    request: Request.make({ enrollment, tab, owner, id: SecureRandom.uuidV4Unsafe(), command }),
    guard: Effect.void
  }).pipe(Effect.catchTag("DraftUnreadable", Effect.die))

/** The file itself, before anyone edited it. */
export const draftSource = Source.decodeEffect({ id: draftId, start, chunks })

/** A file of so many rows, in the pieces the page saves it in. */
export const longSource = (rowCount: number) => {
  const rows = A.makeBy(rowCount, (n) => ({ rowNumber: n + 2, cells }))
  const pieces = A.map(A.chunksOf(rows, chunkRows), (rows, seq) => ({ seq, rows }))
  return Source.decodeEffect({
    id: draftId,
    start: { ...start, rowCount, chunkCount: pieces.length },
    chunks: pieces
  })
}

const others = A.map(["SHH-9574", "Elm", "packaging", "EA", "12.33", "3845"], (text) => ({ text }))

/** A second file, whose one row has another name. */
export const otherSource = Source.decodeEffect({
  id: SecureRandom.uuidV4Unsafe(),
  start: { ...start, key: SecureRandom.uuidV4Unsafe() },
  chunks: [{ seq: 0, rows: [{ rowNumber: 2, cells: others }] }]
})

/** The same rows, read from a sheet of a workbook that somebody named as a CSV. */
export const workbookSource = Source.decodeEffect({
  id: draftId,
  start: { ...start, head: { ...start.head, kind: "Xlsx", sheet: "Stock" } },
  chunks
})

/** Types a quantity into the one row, as it was read from the file. */
export const typesQuantity = (input: { readonly revision: number; readonly value: string }) =>
  Command.cases.Apply.make({
    id: draftId,
    revision: input.revision,
    change: Change.cases.Edit.make({
      row: RowId.make("row-2"),
      patch: Patch.cases.Edit.make({ column: "quantityOnHand", value: input.value }),
      observed: "3845"
    })
  })

/** Saves a file with one edit that was never sent, and returns the draft as it is stored. */
export const stageEdited = Effect.fnUntraced(function* (
  file: typeof draftSource
): Effect.fn.Return<O.Option<Draft>, DatabaseFailure | S.SchemaError, Database> {
  const source = yield* file
  yield* runDraft(Command.cases.Stage.make({ source }))
  yield* runDraft(typesQuantity({ revision: 0, value: "3999" }))
  const { draft } = yield* runDraft(Command.cases.Read.make({}))
  return draft
})

/** Saves the CSV with one edit that was never sent, and returns the draft as it is stored. */
export const stageDraft = stageEdited(draftSource)
