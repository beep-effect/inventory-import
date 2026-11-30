/**
 * The Activity wording shared by the draft projection and the current import store.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { removedLine, reopenedLine } from "@inventory/catalog-domain/Draft/ImportActivity.rules"

describe("Import Activity wording", () => {
  it("says why a taken-back or confirmed import was reopened", () => {
    expect(reopenedLine({ fileName: "items.csv", takenBack: true })).toEqual({
      action: "Reopened an import",
      detail: "items.csv: to review again after it was taken back"
    })
    expect(reopenedLine({ fileName: "items.csv", takenBack: false })).toEqual({
      action: "Reopened an import",
      detail: "items.csv: to fix the rows that were not imported"
    })
  })

  it("counts the rows and says whether the removed import ever imported", () => {
    expect(removedLine({ fileName: "single.csv", rowCount: 1, imported: false })).toEqual({
      action: "Removed an import",
      detail: "single.csv: 1 row, nothing had been imported"
    })
    expect(removedLine({ fileName: "items.csv", rowCount: 2, imported: true })).toEqual({
      action: "Removed an import",
      detail: "items.csv: 2 rows, every item it created had been taken back"
    })
  })
})
