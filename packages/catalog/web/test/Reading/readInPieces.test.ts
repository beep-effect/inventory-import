/**
 * The CSV reader reads text in pieces so the upload screen can say how far it is. The rule that would hurt if wrong:
 * reading in pieces gives exactly the rows, Notes and delimiter of reading at once, wherever a piece ends (inside a
 * quoted line break, between \r and \n, on a doubled quote; csvDifferential.test.ts proves that over the corpus). And
 * the progress it reports never passes its total.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ReadProgress } from "@inventory/catalog-web/Reading/Spreadsheet.rules"
import { readSpreadsheet } from "@inventory/catalog-web/Reading/Spreadsheet.rules"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"

describe("reading CSV text in pieces", () => {
  it.live(
    "reports progress that rises, ends exact, and never passes its total",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, FileProblem | FileMoved | ChunkNotLoaded> {
      const reports: Array<ReadProgress> = []
      const big = `SKU,Name\n${A.join(
        A.makeBy(40_000, (i) => `SKU-${i},Bolt ${i}`),
        "\n"
      )}\n`
      const table = yield* readSpreadsheet({
        sheet: O.none(),
        file: new File([big], "big.csv"),
        onProgress: (progress) => reports.push(progress)
      })
      expect(table.rows.length).toBe(40_000)
      expect(reports.length).toBeGreaterThan(1)
      for (const [before, after] of A.zip(reports, A.drop(reports, 1))) {
        expect(after.rowsRead).toBeGreaterThanOrEqual(before.rowsRead)
      }
      const intermediate = A.take(reports, reports.length - 1)
      expect(A.some(intermediate, (report) => report.rowsRead > 0)).toBe(true)
      for (const report of intermediate) {
        expect(report.exact).toBe(false)
        expect(report.rowsAbout).not.toBeNull()
        expect(report.rowsAbout).toBeGreaterThanOrEqual(report.rowsRead)
      }
      // Rows of the file: the heading and 40,000 rows, not the empty record after the last line break.
      const last = reports[reports.length - 1]
      expect(last).toEqual({ rowsRead: 40_001, rowsAbout: 40_001, exact: true })
    })
  )
})
