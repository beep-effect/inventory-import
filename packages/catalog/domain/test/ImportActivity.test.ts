/**
 * The Activity wording shared by the draft projection and the current import store.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { removedLine, reopenedLine } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"

describe("Import Activity wording", () => {
  it("says why a taken-back or confirmed import was reopened", () => {
    expect(reopenedLine({ fileName: "items.csv", takenBack: true })).toEqual({
      action: "ReopenedAnImport",
      fact: O.some(ActivityFact.cases.ReopenedAfterTakeBack.make({ fileName: "items.csv" })),
      detail: "items.csv: to review again after it was taken back"
    })
    expect(reopenedLine({ fileName: "items.csv", takenBack: false })).toEqual({
      action: "ReopenedAnImport",
      fact: O.some(ActivityFact.cases.ReopenedForRows.make({ fileName: "items.csv" })),
      detail: "items.csv: to fix the rows that were not imported"
    })
  })

  it("counts the rows and says whether what the removed import imported was taken back", () => {
    expect(removedLine({ fileName: "single.csv", rowCount: 1, takenBack: false })).toEqual({
      action: "RemovedAnImport",
      fact: O.some(ActivityFact.cases.RemovedOpen.make({ fileName: "single.csv", rows: 1 })),
      detail: "single.csv: 1 row, nothing had been imported"
    })
    expect(removedLine({ fileName: "items.csv", rowCount: 2, takenBack: true })).toEqual({
      action: "RemovedAnImport",
      fact: O.some(ActivityFact.cases.RemovedAfterTakeBack.make({ fileName: "items.csv", rows: 2 })),
      detail: "items.csv: 2 rows, every item it created had been taken back"
    })
  })
})
