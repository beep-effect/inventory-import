import { RegistryContext } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, expect, it, onTestFinished, vi } from "vitest"

import { emptyState } from "@inventory/review/Draft/DraftStart.rules"
import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
import type { GridRowProps } from "@inventory/review/Grid/GridRow.component"
import { GridRow } from "@inventory/review/Grid/GridRow.component"
import { reasonColumn } from "@inventory/review/Grid/ReviewGrid.data"
import { ReaderScope } from "@inventory/review/Region/RegionReader.atoms"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { TooltipProvider } from "@inventory/ui/components/tooltip"

vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "" })
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
})
afterAll(() => vi.unstubAllGlobals())

const h = React.createElement
const name = ReviewColumn.make({ id: "name", label: "Name", display: identity })
const code = ReviewColumn.make({ id: "code", label: "Part code", display: identity })
const unit = ReviewColumn.make({ id: "unit", label: "Unit", display: identity })
const allColumns = [name, code, unit]
const noop = () => undefined
const ignorePair = dual(2, (_id: string, _value: string): void => undefined)
const actions: GridRowProps["actions"] = {
  accept: noop,
  keep: noop,
  leaveOut: noop,
  putBack: noop,
  edit: dual(3, (_rowId: string, _column: string, _value: string): void => undefined),
  undoFix: ignorePair,
  reject: O.none(),
  peek: () => O.none()
}
const groupActions: GridRowProps["groupActions"] = {
  accept: noop,
  choose: ignorePair,
  toggle: noop,
  acceptRows: noop,
  fold: noop,
  leaveOut: noop,
  revert: noop
}

const draw = (input: { readonly row: ReviewRow; readonly props?: Partial<GridRowProps> }) => {
  const view = A.getUnsafe(
    viewRows({
      columns: allColumns,
      rows: [input.row],
      state: emptyState,
      recheck: O.none(),
      fixable: fixableBy([]),
      rejects: false
    }),
    0
  )
  const registry = AtomRegistry.make()
  onTestFinished(() => registry.dispose())
  const element = h(GridRow, {
    view,
    index: 0,
    measure: noop,
    columns: [name, reasonColumn],
    allColumns,
    under: [],
    dense: false,
    showStatus: false,
    folded: [],
    expanded: false,
    onExpand: noop,
    words: defaultReviewWords,
    group: O.none(),
    banded: false,
    included: true,
    sectioned: false,
    labels: HashMap.empty(),
    kinds: HashMap.empty(),
    actions,
    groupActions,
    readOnly: true,
    rowAction: O.none(),
    cellEditor: O.none(),
    ...input.props
  })
  return ReactDOMServer.renderToStaticMarkup(
    h(
      RegistryContext.Provider,
      { value: registry },
      h(ReaderScope.Provider, null, h(TooltipProvider, null, h("table", null, h("tbody", null, element))))
    )
  )
}

it.each([false, true])(
  "names the folded fields and shows the secondary value under the row name (expanded=%s)",
  (expanded) => {
    const row = ReviewRow.make({
      id: "r1",
      line: 7,
      cells: { name: "Hex bolt", code: "HX-3" },
      decidedBy: O.some("Sam")
    })
    const markup = draw({ row, props: { folded: [unit], under: [code], expanded } })
    expect(markup).toContain(expanded ? "Hide Unit for row 7" : "Show Unit for row 7")
    expect(markup).toContain("Changed by Sam")
    expect(markup).toContain("HX-3")
    expect(markup).toContain("Hex bolt")
  }
)

it("draws a missing name as empty", () => {
  const row = ReviewRow.make({ id: "r2", line: 8, cells: { name: "" } })
  expect(draw({ row })).toContain(">Empty<")
})

it("keeps a problem in a hidden column visible beneath the name", () => {
  const problem = Problem.make({
    kind: "unit",
    reason: O.some("Choose another unit."),
    answer: { kind: "Type", column: "unit" }
  })
  const row = ReviewRow.make({
    id: "r3",
    line: 9,
    cells: { name: "Hex bolt", unit: "bad-unit" },
    standing: ReviewRow.standingOf(O.some(problem))
  })
  const markup = draw({ row })
  expect(markup).toContain("bad-unit")
  expect(markup).toContain("Choose another unit.")
})

it("strikes the name of a left-out row", () => {
  const row = ReviewRow.make({
    id: "r4",
    line: 10,
    cells: { name: "Hex bolt" },
    standing: { kind: "LeftOut", reason: "Removed from this order.", problem: O.none() }
  })
  const markup = draw({ row })
  expect(markup).toContain("<del")
  expect(markup).toContain("Removed from this order.")
})

const missingUnit = ReviewRow.make({
  id: "missing-unit",
  line: 11,
  cells: { name: "Hex bolt", unit: "" },
  standing: ReviewRow.standingOf(O.some(Problem.make({ kind: "unit", answer: { kind: "Type", column: "unit" } })))
})

it("offers the caller's other answer beside the primary editor on an editable problem row", () => {
  const rowAction = vi.fn(() => O.some({ label: "Use the catalog unit", onSelect: noop }))
  const props = { rowAction: O.some(rowAction), readOnly: false }
  const markup = draw({ row: missingUnit, props })
  expect(markup).toContain("Other answers")
  expect(markup).toContain("data-first-action")
  expect(rowAction).toHaveBeenCalledWith(missingUnit)
})

it("gives a grouped problem its inclusion checkbox without requesting a row action", () => {
  const rowAction = vi.fn(() => O.some({ label: "Use the catalog unit", onSelect: noop }))
  const props = { readOnly: false, banded: true, included: false, rowAction: O.some(rowAction) }
  const markup = draw({ row: missingUnit, props })
  expect(markup).toContain('aria-label="In this fix: Hex bolt"')
  expect(markup).not.toContain("Other answers")
  expect(rowAction).not.toHaveBeenCalled()
})

it("keeps the action cell empty for a read-only row that would otherwise ask for a value", () => {
  const rowAction = vi.fn(() => O.some({ label: "Use the catalog unit", onSelect: noop }))
  const markup = draw({ row: missingUnit, props: { rowAction: O.some(rowAction), readOnly: true } })
  expect(markup).not.toContain("data-first-action")
  expect(rowAction).not.toHaveBeenCalled()
})
