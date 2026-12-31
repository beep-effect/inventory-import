/**
 * What this browser keeps of a chosen file while it is sent, and what Continue reads after a refresh. The rule that
 * would hurt if wrong: a workbook that waits for another of its sheets is gone after a refresh, or Continue reads
 * another sheet than the one the person picked.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"

import type { UploadStart } from "@inventory/catalog-web/Upload/Upload.atoms"
import { continueFile, sendFile } from "@inventory/catalog-web/Upload/UploadStep.runtime"
import { UploadEnd } from "@inventory/catalog-web/Upload/values/UploadEnd.value"
import type { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"

const file = new File(["a"], "stock.xlsx", { lastModified: 0 })

/** The first screen with `kept` in its browser: what it saves, lets go, starts and says. */
const screen = (kept: O.Option<File>) => {
  const saved: Array<O.Option<StoredFile>> = []
  const done: Array<string> = []
  const started: Array<UploadStart> = []
  const said: Array<O.Option<string>> = []
  const progress = {
    keepFile: (chosen: File) => done.push(`keep ${chosen.name}`),
    save: ({ file }: { readonly file?: O.Option<StoredFile> }) => {
      assertDefined(file)
      saved.push(file)
    },
    file: (hand: (file: O.Option<File>) => void) => hand(kept),
    clear: () => done.push("clear")
  }
  const start = (upload: UploadStart) => started.push(upload)
  return { progress, start, saved, done, started, said, sayProblem: (problem: O.Option<string>) => said.push(problem) }
}
const sheetOf = (stored: O.Option<StoredFile>) => O.flatMap(stored, ({ sheet }) => sheet)

// Breaks when the picked sheet is not saved with the file, or not read.
it("keeps the file with the sheet the person picked, and reads that sheet", () => {
  const t = screen(O.none())
  sendFile({ ...t, file, sheet: O.some("Stock") })
  expect(A.map(t.started, ({ file, sheet }) => ({ file, sheet }))).toEqual([{ file, sheet: O.some("Stock") }])
  expect([t.done, A.map(t.saved, sheetOf)]).toEqual([["keep stock.xlsx"], [O.some("Stock")]])
})

// Breaks when a workbook that waits for another sheet is let go, or a file refused for good is kept for Continue.
it.each([
  { ends: "waits for another sheet", asks: true, done: ["keep stock.xlsx"] },
  { ends: "is refused for good", asks: false, done: ["keep stock.xlsx", "clear"] }
])("a refused file that $ends", ({ asks, done }) => {
  const t = screen(O.none())
  sendFile({ ...t, file, sheet: O.none() })
  const [upload] = t.started
  assertDefined(upload)
  upload.onEnd(UploadEnd.cases.Refused.make({ asks }))
  expect(t.done).toEqual(done)
})

// Breaks when Continue lets the reader choose the sheet again after the person had picked one.
it("continues a kept file from the sheet that was being read", () => {
  const first = screen(O.none())
  sendFile({ ...first, file, sheet: O.some("Stock") })
  const stopped = A.head(first.saved).pipe(O.flatten, O.getOrThrow)
  const after = screen(O.some(file))
  continueFile({ ...after, stopped })
  expect(A.map(after.started, ({ sheet }) => sheet)).toEqual([O.some("Stock")])
  const gone = screen(O.none())
  continueFile({ ...gone, stopped })
  expect([gone.started, gone.done]).toEqual([[], ["clear"]])
  expect(gone.said).toEqual([O.some("stock.xlsx is no longer kept in this browser. Choose it again.")])
})
