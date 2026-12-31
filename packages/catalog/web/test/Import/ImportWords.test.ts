/**
 * The import's words as a person reads them: every status word the result and the review share, the words the review
 * step takes from them, and the line that says a column of the file is not imported.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Str from "effect/String"

import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { importWords, reviewStepWords } from "@inventory/catalog-web/Import/ImportWords.data"
import { notImportedColumn, notImportedSentences } from "@inventory/catalog-web/Import/ImportWords.rules"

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
    const said = (column: { readonly label: string; readonly filled: number }) =>
      notImportedColumn({ words: englishWords, column })
    expect(said({ label: "Internal Notes", filled: 20 })).toBe(
      "“Internal Notes” is not imported (20 rows have a value)"
    )
    expect(said({ label: "Bin", filled: 1 })).toBe("“Bin” is not imported (1 row has a value)")
    expect(said({ label: "Bin", filled: 0 })).toBe("“Bin” is not imported (0 rows have a value)")
  })

  // Breaks when every column is named however many there are, or when the count starts at a third column.
  it("names up to three columns that are not imported, and none once there are four", () => {
    const sentences = (count: number) =>
      notImportedSentences({
        words: englishWords,
        columns: A.take(
          A.makeBy(185, (index) => ({ label: `Extra ${index + 1}`, filled: index })),
          count
        )
      })
    expect(A.map([0, 1, 3, 4, 185], (count) => sentences(count).length)).toEqual([0, 1, 3, 0, 0])
    expect(sentences(3)[2]).toBe("“Extra 3” is not imported (2 rows have a value)")
  })

  // Breaks when the sentence holds the whole of a name as long as a cell may be.
  it("cuts a very long column name short in the sentence", () => {
    const columns = [{ label: Str.repeat(32_767)("x"), filled: 1 }]
    expect(notImportedSentences({ words: englishWords, columns })).toEqual([
      `“${Str.repeat(39)("x")}…” is not imported (1 row has a value)`
    ])
  })
})
