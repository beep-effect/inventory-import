/**
 * The Result step names the parts of what was not imported, counted from the stored rows, and adds every outcome up to
 * the rows of the file; an import confirmed before a confirm kept the outcome shows its unsettled rows together.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { countNotImportedParts } from "@inventory/catalog-contract/Import/values/NotImportedPart.value"
import type { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { OutcomeReason, RowOutcome, outcomeOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { notImportedSentence, someUnsplit, sumSentence } from "@inventory/catalog-web/Result/ResultParts.rules"

const at = DateTime.makeUnsafe("2026-12-09T05:06:15.445Z")
const reasons = (unsettled: O.Option<"Decision" | "Cannot">) =>
  OutcomeReason.cases.RowReasons.make({ reasons: [], unsettled })
// A reason as an earlier confirm stored it reads with no outcome (the contract's test decodes that JSON).
const earlier = OutcomeReason.cases.RowReasons.make({ reasons: [] })

type Stored = readonly [OutcomeKind, OutcomeReason, DecidedBy]
const nobody = DecidedBy.cases.Nobody.make({})
const person = DecidedBy.cases.Person.make({ name: O.none() })
const created: Stored = ["Created", reasons(O.none()), nobody]
const already: Stored = ["Already", reasons(O.none()), nobody]

const resultOf = (stored: ReadonlyArray<Stored>) => {
  const rows = A.map(stored, ([outcome, reason, decidedBy], index) =>
    outcomeOf({
      rowNumber: index + 2,
      part: O.none(),
      sku: `SKU-${index}`,
      name: "Hex bolt",
      outcome,
      reason,
      decidedBy
    })
  )
  return ImportResult.make({
    importedBy: "Dana Whitfield",
    importedAt: at,
    ...RowOutcome.Collection.countOutcomes(rows),
    fixed: { rows: 0, cells: 0 },
    rows
  })
}

// The parts of Not imported add up to it, and the outcomes to the rows of the file.
const addsUp = (result: ImportResult) => {
  const parts = R.reduce(countNotImportedParts(result.rows), 0, (sum, count) => sum + count)
  const outcomes = Num.sumAll([result.created, result.updated, result.already, result.notImported, result.takenBack])
  return parts === result.notImported && outcomes === result.rows.length
}

describe("the Result step's parts", () => {
  it("names each part of Not imported for an import that kept its outcomes, and adds them up", () => {
    const result = resultOf([
      created,
      created,
      already,
      ["NotImported", reasons(O.some("Decision")), nobody],
      ["NotImported", reasons(O.some("Decision")), nobody],
      ["NotImported", reasons(O.some("Cannot")), nobody],
      ["NotImported", reasons(O.none()), person],
      ["NotImported", OutcomeReason.cases.ChangedAfterConfirm.make({ sku: "SKU-8" }), nobody]
    ])
    expect(addsUp(result)).toBe(true)
    expect(notImportedSentence(result)).toBe(
      "Not imported 5: Needs a decision 2 · Cannot import 1 · Left out 1 · Changed after Confirm 1"
    )
    expect(sumSentence({ result, fileName: "items.csv" })).toBe(
      "Imported 2 + Already there 1 + Not imported 5 = 8 rows in items.csv"
    )
    expect(someUnsplit(result)).toBe(false)
  })

  it("counts an earlier import's unsettled rows together, says why, and still adds them up", () => {
    const result = resultOf([
      created,
      ["NotImported", earlier, nobody],
      ["NotImported", OutcomeReason.cases.AsWritten.make({ text: "Cost is missing." }), nobody],
      ["NotImported", earlier, person]
    ])
    expect(addsUp(result)).toBe(true)
    expect(notImportedSentence(result)).toBe("Not imported 3: Left out 1 · Not settled 2")
    expect(sumSentence({ result, fileName: "items.csv" })).toBe("Imported 1 + Not imported 3 = 4 rows in items.csv")
    expect(someUnsplit(result)).toBe(true)
  })

  it("says nothing of parts when every row came in", () => {
    expect(notImportedSentence(resultOf([created, already]))).toBe("")
  })
})
