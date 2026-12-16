/**
 * The import's words as a person reads them: every status word the result and the review share, the words the review
 * step takes from them, and the line that says a column of the file is not imported.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { importWords, reviewStepWords } from "@inventory/catalog-web/Import/ImportWords.data"
import { notImportedColumn } from "@inventory/catalog-web/Import/ImportWords.rules"

describe("the import's words", () => {
  it("names each status once, as the result's pills and tabs read it", () => {
    expect(importWords).toEqual({
      Created: "Imported",
      Updated: "Updated",
      Already: "Already there",
      NotImported: "Not imported",
      TakenBack: "Taken back",
      all: "All",
      notRecorded: "Not recorded",
      changedAtWrite: "Changed after Confirm",
      unsplit: "Not settled",
      unsplitNote:
        "Not settled: this import was confirmed before the app kept which of these rows needed a decision and which could not be imported, so they are counted together."
    })
  })

  it("gives the review step the words it shares with the result, and only those", () => {
    expect(reviewStepWords).toEqual({ stored: "Already there", all: "All" })
  })

  it("says a column of the file is not imported, with the rows that hold a value in it", () => {
    expect(notImportedColumn({ label: "Internal Notes", filled: 20 })).toBe(
      "“Internal Notes” is not imported (20 rows have a value)"
    )
    expect(notImportedColumn({ label: "Bin", filled: 1 })).toBe("“Bin” is not imported (1 row has a value)")
    expect(notImportedColumn({ label: "Bin", filled: 0 })).toBe("“Bin” is not imported (0 rows have a value)")
  })
})
