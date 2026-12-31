/**
 * How an upload advances, what it asks the runner to do, and how far the screen says it is. The rule that would hurt most if wrong: the screen never says more
 * rows are done than there are ("Saving 51,000 of 50,000 rows"), whatever the estimate did and however often a piece
 * was sent again.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { rowsAbout, savedRows } from "@inventory/catalog-domain/Staging/Upload.rules"
import { progressOf } from "@inventory/catalog-web/Upload/Upload.rules"
import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
import { RefusedWorkbook } from "@inventory/catalog-web/Upload/values/RefusedWorkbook.value"
import { rowsOf } from "@inventory/catalog-web/Upload/values/RowEstimate.value"

const reading = ({
  rowsRead,
  rowsAbout,
  exact
}: {
  readonly rowsRead: number
  readonly rowsAbout: O.Option<number>
  readonly exact: boolean
}): UploadState.State.Reading =>
  UploadState.State.cases.Reading.make({ fileName: "items.csv", rowsRead, rows: rowsOf({ rowsAbout, exact }) })

const saving = ({ rowsSaved, rows }: { readonly rowsSaved: number; readonly rows: number }) =>
  progressOf({
    state: UploadState.State.cases.Saving.make({
      fileName: "items.csv",
      uploadId: ImportId.make("00000000-0000-4000-8000-000000000001"),
      rowsSaved,
      rows
    })
  })

describe("upload transitions", () => {
  const fileName = "stock.csv"
  const uploadId = ImportId.make("00000000-0000-4000-8000-000000000001")
  const rows = 19
  const opened = UploadState.State.cases.Reading.make({
    fileName,
    rowsRead: 0,
    rows: rowsOf({ rowsAbout: O.none(), exact: false })
  })
  const staged = UploadState.State.cases.Saving.make({ fileName, uploadId, rowsSaved: 7, rows })
  const preparing = UploadState.State.cases.Preparing.make({ fileName, uploadId, rows })
  const problem = fileProblem.emptyFile({ fileName })
  const refused = UploadState.State.cases.Refused.make({ problem, workbook: O.none() })

  it("Started opens the chosen file at zero with an unknown total", () => {
    const result = UploadState.update(UploadState.initial, UploadState.Message.cases.Started.make({ fileName }))
    expect(result).toEqual({ state: opened, intents: [] })
  })

  it("ReadProgress keeps the reader's row count and estimate", () => {
    const estimate = rowsOf({ rowsAbout: O.some(23), exact: false })
    const message = UploadState.Message.cases.ReadProgress.make({ fileName, rowsRead: 9, rows: estimate })
    expect(UploadState.update(opened, message)).toEqual({
      state: UploadState.State.cases.Reading.make({ fileName, rowsRead: 9, rows: estimate }),
      intents: []
    })
  })

  it("SavingStarted starts at zero saved and requests the review prefetch", () => {
    const message = UploadState.Message.cases.SavingStarted.make({ fileName, uploadId, rows })
    expect(UploadState.update(opened, message)).toEqual({
      state: UploadState.State.cases.Saving.make({ fileName, uploadId, rowsSaved: 0, rows }),
      intents: [UploadState.Intent.cases.PrefetchReview.make({})]
    })
  })

  it("PieceSaved shows the acknowledged rows and requests the review prefetch again", () => {
    const message = UploadState.Message.cases.PieceSaved.make({ fileName, uploadId, rowsSaved: 14, rows })
    expect(UploadState.update(staged, message)).toEqual({
      state: UploadState.State.cases.Saving.make({ fileName, uploadId, rowsSaved: 14, rows }),
      intents: [UploadState.Intent.cases.PrefetchReview.make({})]
    })
  })

  it("LastSent starts preparing the review and marks the final request", () => {
    const message = UploadState.Message.cases.LastSent.make({ fileName, uploadId, rows })
    expect(UploadState.update(staged, message)).toEqual({
      state: preparing,
      intents: [UploadState.Intent.cases.MarkLast.make({})]
    })
  })

  it("CancelPressed marks cancellation both before and after the upload receives an ID", () => {
    for (const { previous, id } of [
      { previous: opened, id: O.none<ImportId>() },
      { previous: staged, id: O.some(uploadId) }
    ]) {
      const message = UploadState.Message.cases.CancelPressed.make({ fileName, uploadId: id })
      expect(UploadState.update(previous, message)).toEqual({
        state: UploadState.State.cases.Cancelling.make({ fileName, uploadId: id }),
        intents: [UploadState.Intent.cases.MarkLast.make({})]
      })
    }
  })

  it("Refused retains the original file problem", () => {
    const message = UploadState.Message.cases.Refused.make({ problem, workbook: O.none() })
    expect(UploadState.update(opened, message)).toEqual({ state: refused, intents: [] })
  })

  // Breaks when the workbook is dropped on the way: the refusal would offer no other sheet.
  it("Refused keeps the workbook whose other sheets can be read, and asks for one", () => {
    const sheet = { visibility: "visible" as const, rowCount: 20 }
    const workbook = RefusedWorkbook.make({
      file: new File(["a"], "stock.xlsx"),
      sheets: [
        SheetSummary.make({ ...sheet, name: "Items", position: 1 }),
        SheetSummary.make({ ...sheet, name: "Stock", position: 2 })
      ]
    })
    const { state } = UploadState.update(
      opened,
      UploadState.Message.cases.Refused.make({ problem, workbook: O.some(workbook) })
    )
    expect(state).toEqual(UploadState.State.cases.Refused.make({ problem, workbook: O.some(workbook) }))
    expect(A.map([state, refused, opened], UploadState.asksSheet)).toEqual([true, false, false])
  })

  it("Outdated retains the chosen file name for reload", () => {
    const message = UploadState.Message.cases.Outdated.make({ fileName })
    expect(UploadState.update(opened, message)).toEqual({
      state: UploadState.State.cases.Outdated.make({ fileName }),
      intents: []
    })
  })

  it("Failed reports which step failed and what the person can do", () => {
    const message = "The connection was lost. Try saving again."
    const failure = UploadState.Message.cases.Failed.make({ fileName, step: "Save", message })
    expect(UploadState.update(staged, failure)).toEqual({
      state: UploadState.State.cases.Failed.make({ fileName, step: "Save", message }),
      intents: []
    })
  })

  it("Ended clears the upload after completion", () => {
    expect(UploadState.update(preparing, UploadState.Message.cases.Ended.make({}))).toEqual({
      state: UploadState.State.cases.Idle.make({}),
      intents: []
    })
  })

  it("Dismissed clears the file problem", () => {
    expect(UploadState.update(refused, UploadState.Message.cases.Dismissed.make({}))).toEqual({
      state: UploadState.State.cases.Idle.make({}),
      intents: []
    })
  })
})

describe("progress", () => {
  const Count = S.Int.check(S.isBetween({ minimum: 0, maximum: 120_000 }))

  it.prop(
    "never reports more rows done than the total while reading, whatever the estimate",
    { read: Count, about: S.Option(Count), exact: S.Boolean },
    ({ read, about, exact }) => {
      const state = reading({ rowsRead: read, rowsAbout: about, exact })
      const { done, total } = progressOf({ state })
      expect(done).toBe(read)
      expect(total).toEqual(O.map(about, (estimate) => Math.max(read, estimate)))
      expect(state.rows.kind).toBe(
        O.match(about, { onNone: () => "Unknown", onSome: () => (exact ? "Counted" : "About") })
      )
    }
  )

  it.prop(
    "never reports less than none or more than the file while saving",
    {
      // A count from a piece sent twice or an answer out of order can be anything, below zero included.
      saved: S.Int.check(S.isBetween({ minimum: -1_000, maximum: 120_000 })),
      rows: S.Int.check(S.isBetween({ minimum: 1, maximum: 50_000 }))
    },
    ({ saved, rows }) => {
      const { done, total } = saving({ rowsSaved: saved, rows })
      expect(total).toEqual(O.some(rows))
      expect(done).toBe(Num.clamp(saved, { minimum: 0, maximum: rows }))
    }
  )

  it("follows a CSV whose first pieces are shorter than its last, without passing the total", () => {
    // Short rows first make the estimate too low; it rises with the rows read and ends at the count.
    const total = 4_000_000
    const pieceSize = 250_000
    const rows = Iterable.reduce(Iterable.range(1, total / pieceSize), 0, (rowsSoFar, piece) => {
      const chars = piece * pieceSize
      const rowsRead = rowsSoFar + (chars <= 1_000_000 ? 6_000 : 2_500)
      const about = rowsAbout({ rowsRead, charsRead: chars, charsTotal: total })
      const { done, total: shown } = progressOf({
        state: reading({ rowsRead, rowsAbout: O.some(about), exact: false })
      })
      expect(shown).toEqual(O.some(Math.max(done, about)))
      return rowsRead
    })
    expect(rowsAbout({ rowsRead: rows, charsRead: total, charsTotal: total })).toBe(rows)
  })

  it("keeps a larger estimate, floors a smaller one at rows read, and uses the final count", () => {
    expect(progressOf({ state: reading({ rowsRead: 12, rowsAbout: O.some(20), exact: false }) }).total).toEqual(
      O.some(20)
    )
    expect(progressOf({ state: reading({ rowsRead: 12, rowsAbout: O.some(10), exact: false }) }).total).toEqual(
      O.some(12)
    )
    const counted = reading({ rowsRead: 16, rowsAbout: O.some(16), exact: true })
    expect(counted.rows).toEqual({ kind: "Counted", n: 16 })
    expect(progressOf({ state: counted })).toEqual({ done: 16, total: O.some(16) })
  })

  it("reports partial saves and clamps counts outside the file", () => {
    expect(saving({ rowsSaved: 3, rows: 8 })).toEqual({ done: 3, total: O.some(8) })
    expect(saving({ rowsSaved: -1, rows: 8 })).toEqual({ done: 0, total: O.some(8) })
    expect(saving({ rowsSaved: 9, rows: 8 })).toEqual({ done: 8, total: O.some(8) })
  })

  it.prop(
    "counts a piece sent again once, so saved rows never pass the file's rows",
    {
      sizes: S.Array(S.Int.check(S.isBetween({ minimum: 1, maximum: chunkRows }))).check(
        S.isMinLength(1),
        S.isMaxLength(12)
      ),
      acknowledged: S.Array(S.Int.check(S.isBetween({ minimum: 0, maximum: 11 }))).check(S.isMaxLength(40))
    },
    ({ sizes, acknowledged }) => {
      const rows = Num.sumAll(sizes)
      const seen = A.filter(acknowledged, (seq) => seq < sizes.length)
      expect(savedRows({ chunkSizes: sizes, acknowledged: seen })).toBeLessThanOrEqual(rows)
      // Every piece acknowledged, in any order and any number of times: exactly the file's rows.
      const all = [...seen, ...A.makeBy(sizes.length, (seq) => seq)]
      expect(savedRows({ chunkSizes: sizes, acknowledged: all })).toBe(rows)
    }
  )

  it("shows a workbook that is still opening as having no total yet", () => {
    expect(progressOf({ state: reading({ rowsRead: 0, rowsAbout: O.none(), exact: false }) })).toEqual({
      done: 0,
      total: O.none()
    })
  })
})
