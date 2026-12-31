import { RegistryContext } from "@effect/atom-react"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, expect, it, onTestFinished, vi } from "vitest"

import { emptyState } from "@inventory/review/Draft/DraftStart.rules"
import { HistoryStep } from "@inventory/review/Draft/values/HistoryStep.value"
import { ReviewHistory } from "@inventory/review/Draft/values/ReviewHistory.value"
import type { ReviewRegionProps } from "@inventory/review/Region/ReviewRegion.component"
import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { LoadState, RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { Activity } from "@inventory/review/Region/values/Activity.value"
import { ColumnMatch } from "@inventory/review/Region/values/ColumnMatch.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { windowWidth } from "@inventory/ui/ContentWidth.atoms"

vi.hoisted(() => {
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1600, location: new URL("https://example.test/review") })
  )
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), { cookie: "", createElement: () => ({ getContext: () => null }) })
  )
  // ui-sdk asks whether the browser has the top layer before it draws a popup: this one has, so it draws in place.
  vi.stubGlobal(
    "HTMLElement",
    class {
      showPopover() {}
    }
  )
})
vi.mock("@inventory/ui/components/toast", () => ({
  toast: Object.assign(
    vi.fn(() => "1"),
    {
      success: vi.fn(() => "1"),
      info: vi.fn(() => "1"),
      warning: vi.fn(() => "1"),
      error: vi.fn(() => "1"),
      loading: vi.fn(() => "1"),
      promise: vi.fn(() => "1"),
      update: vi.fn(() => true),
      dismiss: vi.fn()
    }
  ),
  Toaster: () => null
}))
afterAll(() => vi.unstubAllGlobals())

const h = React.createElement
type RenderInput = Partial<
  Pick<
    ReviewRegionProps,
    | "activity"
    | "rows"
    | "explain"
    | "history"
    | "load"
    | "mode"
    | "onShowMatching"
    | "readOnly"
    | "summary"
    | "summaryAction"
    | "summaryNote"
  >
> & { readonly columns: ReadonlyArray<ReviewColumn> }

const drawAt = ({ width, columns, ...options }: RenderInput & { readonly width: number }) => {
  const registry = AtomRegistry.make({ initialValues: [[windowWidth, width]] })
  onTestFinished(() => registry.dispose())
  const decisions = Atom.make(emptyState)
  const region = h(ReviewRegion, {
    title: "Order lines",
    noun: ["line", "lines"],
    columns: Atom.make(columns),
    rows: Atom.make([]),
    decisions,
    keepState: decisions,
    problemKinds: Atom.make([]),
    summary: [],
    mode: RegionMode.Embedded(),
    ...options
  })
  return ReactDOMServer.renderToStaticMarkup(h(RegistryContext.Provider, { value: registry }, region))
}

const draw = (input: RenderInput) => drawAt({ ...input, width: 1600 })
const drawPhone = (input: RenderInput) => drawAt({ ...input, width: 390 })

it("shows the embedded title and loading placeholders until its rows arrive", () => {
  const markup = draw({ columns: [], load: LoadState.Loading() })
  expect(markup).toMatch(/<h2[^>]*>Order lines<\/h2>/)
  expect(markup).toContain('data-slot="skeleton"')
  expect(markup).not.toContain("data-import-button")
})

it("replaces the grid with the caller's failure message and retry action", () => {
  const markup = draw({
    columns: [],
    load: LoadState.Failed({ error: "The order could not be read.", onRetry: O.some(vi.fn()) })
  })
  expect(markup).toContain("The order could not be read.")
  expect(markup).toContain("Try again")
  expect(markup).not.toContain('data-slot="skeleton"')
})

it("counts unmatched file columns in the matching button when the caller offers the matching step", () => {
  const unit = ReviewColumn.make({
    id: "unit",
    label: "Unit",
    display: identity,
    match: O.some(ColumnMatch.cases.Unmatched.make({ candidates: [] }))
  })
  const loaded = { load: LoadState.Ready(), columns: [unit] }
  const withMatching = draw({ ...loaded, onShowMatching: vi.fn() })
  expect(withMatching).toContain('aria-label="Matched columns: 1 column to match"')
  expect(draw(loaded)).not.toContain("1 column to match")
})

// Breaks when the note goes the way of the summary's action, which a person who may only look does not get.
it("keeps the note beside the summary for a person who may only look", () => {
  const markup = draw({
    columns: [],
    load: LoadState.Ready(),
    readOnly: Atom.make(true),
    summary: ["25 rows read"],
    summaryNote: "4 columns are not imported",
    summaryAction: "Suggest fixes"
  })
  expect(markup).toContain("25 rows read</span>4 columns are not imported")
  expect(markup).not.toContain("Suggest fixes")
})

it("keeps a failure without a retry readable", () => {
  const markup = draw({
    columns: [],
    load: LoadState.Failed({ error: "Order lines are unavailable.", onRetry: O.none() })
  })
  expect(markup).toContain("Order lines are unavailable.")
  expect(markup).not.toContain("Try again")
})

it("shows the standalone title and caller's summary but hides editing actions in read-only review", () => {
  const input = {
    columns: [],
    mode: RegionMode.Standalone({ onImport: vi.fn() }),
    summary: ["12 lines read", "2 sheets checked"],
    summaryAction: h("span", null, "Suggest fixes")
  }
  const editable = draw(input)
  expect(editable).toMatch(/<h1[^>]*>Order lines<\/h1>/)
  expect(editable).toContain("12 lines read · 2 sheets checked")
  expect(editable).toContain("Suggest fixes")
  expect(draw({ ...input, readOnly: Atom.make(true) })).not.toContain("Suggest fixes")
})

it("uses the caller's next undo and redo labels and hides the controls for read-only review", () => {
  const undo = HistoryStep.make({ step: "undo", change: 1, label: "First edit", kind: "Row", rows: ["one"] })
  const redo = HistoryStep.make({ step: "redo", change: 2, label: "Second edit", kind: "Row", rows: ["two"] })
  const history = {
    stacks: Atom.make(ReviewHistory.make({ undo: [undo], redo: [redo] })),
    onPress: Atom.writable(() => undefined, vi.fn())
  }
  const input = { columns: [], history }
  const editable = draw(input)
  expect(editable).toContain('aria-label="Undo: First edit"')
  expect(editable).toContain('aria-label="Redo: Second edit"')
  expect(draw({ ...input, readOnly: Atom.make(true) })).not.toContain('aria-label="Undo: First edit"')
})

it("offers flag explanations when loaded and keeps the caller's renderer idle while the sheet is closed", () => {
  const explain = vi.fn(() => "Flag details")
  expect(draw({ columns: [], explain })).toContain('aria-label="Why flagged?"')
  expect(draw({ columns: [], explain, load: LoadState.Loading() })).not.toContain('aria-label="Why flagged?"')
  expect(explain).not.toHaveBeenCalled()
})

it("draws the phone queue under its labelled review section and replaces it when the rows fail", () => {
  const ready = drawPhone({ columns: [] })
  expect(ready).toMatch(/<section[^>]*data-review-region[^>]*aria-labelledby=/)
  expect(ready).toContain('data-queue=""')
  expect(ready).toContain('role="status"')
  const failed = drawPhone({
    columns: [],
    load: LoadState.Failed({ error: "No lines available.", onRetry: O.some(vi.fn()) })
  })
  expect(failed).toContain("No lines available.")
  expect(failed).toContain("Try again")
  expect(failed).not.toContain('data-queue=""')
})

it("keeps activity available during phone loading while flag explanations wait for rows", () => {
  const activity = Activity.make({ allowed: [], steps: [], facts: [] })
  const input = { columns: [], activity, explain: vi.fn() }
  const ready = drawPhone(input)
  expect(ready).toContain('aria-label="Activity"')
  expect(ready).toContain('aria-label="Why flagged?"')
  const loading = drawPhone({ ...input, load: LoadState.Loading() })
  expect(loading).toContain('aria-label="Activity"')
  expect(loading).not.toContain('aria-label="Why flagged?"')
})

it("offers the import action for a ready standalone row and hides it in read-only or embedded review", () => {
  const rows = Atom.make([ReviewRow.make({ id: "r1", line: 2, cells: { name: "Nut" } })])
  const input = { columns: [], rows, mode: RegionMode.Standalone({ onImport: vi.fn() }) }
  expect(drawPhone(input)).toContain("data-import-button")
  expect(drawPhone({ ...input, readOnly: Atom.make(true) })).not.toContain("data-import-button")
  expect(drawPhone({ ...input, mode: RegionMode.Embedded() })).not.toContain("data-import-button")
})
