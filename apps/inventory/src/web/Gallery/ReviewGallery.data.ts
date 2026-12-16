/**
 * Rows, columns and labels for the development review gallery.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"

import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { problemKinds } from "@inventory/review/fixtures/fabrication"

import { belowZero } from "./ReviewGallery.rules.ts"
import { GalleryState } from "./values/GalleryState.value.ts"

/**
 * Each case as the menu names it.
 *
 * @category formatting
 */
export const stateLabel = GalleryState.match({
  default: () => "Default: 178 rows",
  stored: () => "Some already there",
  elsewhere: () => "Some can't be fixed here",
  settled: () => "Every row already there",
  unmatched: () => "A column to match",
  readonly: () => "Read only",
  loading: () => "Loading",
  empty: () => "Empty file",
  clear: () => "All clear",
  error: () => "Error",
  big: () => "5,000 rows",
  parent: () => "Records with a parent",
  months: () => "One line, several records",
  weak: () => "A weak name guess"
})
/**
 * Rows whose items are in stock already: nothing is written for them and nothing is asked.
 *
 * @category constants
 */
export const storedRows: ReadonlyArray<ReviewRow> = [
  ReviewRow.make({
    id: "stored-1",
    line: 180,
    cells: { name: "Hex bolt M8 × 30", sku: "HB-M8-30", unit: "pcs", onHand: "400" },
    standing: { kind: "Stored" }
  }),
  ReviewRow.make({
    id: "stored-2",
    line: 181,
    cells: { name: "Flat bar 40 × 5", sku: "FB-40-5", unit: "m", onHand: "60" },
    standing: { kind: "Stored" }
  }),
  ReviewRow.make({
    id: "stored-3",
    line: 182,
    cells: { name: "Weld wire 0.9 mm", sku: "WW-09", unit: "kg", onHand: "15" },
    standing: { kind: "Stored" }
  })
]

/**
 * A kind of problem nothing on the review can settle: the supplier is not in the shop's supplier list yet, and only
 * that list can add one. Its rows are counted apart, say why, and hold nothing back.
 */
const newSupplier: ProblemKind = ProblemKind.make({
  id: "supplier",
  label: "New supplier",
  tone: "Blocker",
  help: O.some("Add the supplier to your supplier list, then load the file again."),
  fixable: false
})
/**
 * The usual stock problems and a supplier that must be added elsewhere.
 *
 * @category constants
 */
export const elsewhereKinds: ReadonlyArray<ProblemKind> = [...problemKinds, newSupplier]

/** Every supplier example supplies its name, SKU and supplier. */
const elsewhereItems: ReadonlyArray<readonly [string, string, string]> = [
  ["Square tube 40 × 40", "ST-40-2", "Ridgeline Metals"],
  ["Angle iron 30 × 3", "AI-30-3", "Ridgeline Metals"],
  ["Cutting disc 125 mm", "CD-125", "Sample Abrasives"]
]

/**
 * Rows whose supplier is not in the list yet, each with its own reason.
 *
 * @category constants
 */
export const elsewhereRows: ReadonlyArray<ReviewRow> = A.map(elsewhereItems, ([name, sku, supplier], index) =>
  ReviewRow.make({
    id: `elsewhere-${index + 1}`,
    line: 183 + index,
    cells: { name, sku, unit: "pcs", onHand: "10", supplier },
    standing: ReviewRow.standingOf(
      O.some(
        Problem.make({
          kind: newSupplier.id,
          answer: { kind: "Type", column: "supplier" },
          reason: O.some(`Supplier ${supplier} is not in your supplier list yet.`)
        })
      )
    )
  })
)

/**
 * A file with a line per item and a count per month: each month is its own record, so two rows share a line. The
 * Month column tells them apart on every row, and each row's label names it in the region's sentences ("Leave row
 * 3 · Feb out").
 *
 * @category constants
 */
export const monthColumns: ReadonlyArray<ReviewColumn> = [
  ReviewColumn.make({ display: identity, id: "name", label: "Item", size: "Fill", width: O.some(200), core: true }),
  ReviewColumn.make({ display: identity, id: "sku", label: "SKU", code: true, search: true, core: true, under: true }),
  ReviewColumn.make({ display: identity, id: "month", label: "Month", core: true, context: true, facet: true }),
  ReviewColumn.make({ display: identity, id: "unit", label: "Unit", core: true }),
  ReviewColumn.make({
    display: identity,
    id: "onHand",
    label: "On hand",
    align: O.some("right"),
    core: true,
    context: true
  })
]

/**
 * Example item lines containing two months of stock counts each.
 *
 * @category constants
 */
export const monthItems = [
  { name: "Flat bar 40 × 5", sku: "FB-40-5", unit: "m", counts: ["120", "96"] },
  { name: "Hex bolt M8 × 30", sku: "HB-M8-30", unit: "pcs", counts: ["400", "-20"] },
  { name: "Weld wire 0.9 mm", sku: "WW-09", unit: "kg", counts: ["15", "12"] }
]
/**
 * One review record for each item and month.
 *
 * @category constants
 */
export const monthRows: ReadonlyArray<ReviewRow> = A.flatMap(monthItems, (item, index) =>
  A.map(item.counts, (onHand, part) => {
    const line = index + 2
    const month = part === 0 ? "Jan" : "Feb"
    const problem = belowZero(onHand, month)
    return ReviewRow.make({
      id: `line-${line}.${part + 1}`,
      line,
      label: O.some(`${line} · ${month}`),
      cells: { name: item.name, sku: item.sku, month, unit: item.unit, onHand },
      standing: ReviewRow.standingOf(problem)
    })
  })
)
