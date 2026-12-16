import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { vi } from "vitest"

import { kindsOf } from "@inventory/review/Draft/DraftWords.rules"
import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
import type { Entry } from "@inventory/review/Draft/values/Entry.value"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { RowView } from "@inventory/review/Draft/values/RowView.value"
import { actionsFit, statusFit } from "@inventory/review/Grid/GridWidths.rules"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { columns, makeRows, problemKinds, recheck } from "@inventory/review/fixtures/fabrication"

// No canvas in Node: a text's width is then its length, which is all these widths need.
vi.hoisted(() => {
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => null }) } })
})

// The gallery's made-up stock file: 42 of its 178 rows need the person.
const views = viewRows({
  columns,
  fixable: fixableBy([]),
  rejects: false,
  rows: makeRows({ size: 178 }),
  state: ReviewState.empty,
  recheck: O.some(recheck)
})
const asking: ReadonlyArray<Entry> = A.map(A.filter(views, RowView.guards.Needs), (view): Entry => ({
  type: "Row",
  view
}))

describe("the grid's widths", () => {
  it("a review open only to look gives its actions column the quiet width: it has no answers to press", () => {
    const answering = actionsFit({ entries: asking, columns, readOnly: false, rowAction: O.none() })
    expect(answering).toBeGreaterThanOrEqual(240)
    expect(actionsFit({ entries: asking, columns, readOnly: true, rowAction: O.none() })).toBe(120)
  })

  it("a long problem label never makes the Status column wider than 200 px", () => {
    const long = A.map(problemKinds, (kind) =>
      kind.id === "unit"
        ? ProblemKind.make(Struct.assign(kind, { label: "A unit that is on no list this organization keeps" }))
        : kind
    )
    expect(statusFit({ views, kinds: kindsOf(problemKinds), words: defaultReviewWords })).toBeLessThan(200)
    expect(statusFit({ views, kinds: kindsOf(long), words: defaultReviewWords })).toBe(200)
  })
})
