import { assertDefined } from "@effect/vitest/utils"
import * as O from "effect/Option"

import * as React from "react"
import { expect, it, vi } from "vitest"

import { Primary } from "@inventory/review/Draft/Confirm.rules"
import { count } from "@inventory/review/Draft/Counts.rules"
import { emptyState } from "@inventory/review/Draft/DraftStart.rules"
import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
import {
  ReviewImportAction,
  ReviewImportDownload,
  ReviewImportTally
} from "@inventory/review/Region/ReviewImport.component"
import { RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"

import { draw } from "../support/Markup.ts"

const h = React.createElement

const action = {
  main: Primary.Import({ label: "Import ready rows" }),
  needsConfirmation: true,
  ready: 3,
  held: 2,
  importing: false,
  importHeld: false,
  narrow: false,
  waits: false,
  confirmOpen: false,
  buttonRef: null,
  onPress: vi.fn(),
  emptyAction: null
}

/** The import button's own tag. Its class list names `disabled:` styles whether or not it can be pressed. */
const importButton = (markup: string): string => {
  const tag = /<button[^>]*data-import-button[^>]*>/.exec(markup)?.[0]
  assertDefined(tag)
  return tag
}

/** The attribute itself, never a class that names it. */
const turnedOff = / disabled=""/

it("can be pressed while nothing is held or written", () => {
  const button = importButton(draw(h(ReviewImportAction, action)))
  expect(button).toContain("disabled:")
  expect(button).not.toMatch(turnedOff)
})

it("shows both the ready and excluded row counts on the import button", () => {
  expect(draw(h(ReviewImportAction, action))).toContain("Import 3, skip 2")
})

it("requires a person for a direct import and leaves a dialog opener available for inspection", () => {
  const ready = { ...action, needsConfirmation: false, held: 0 }
  expect(draw(h(ReviewImportAction, ready))).toContain('data-agent-confirm="Import ready rows"')
  expect(draw(h(ReviewImportAction, { ...ready, narrow: true }))).toContain('data-agent-confirm="Import ready rows"')
  expect(draw(h(ReviewImportAction, action))).not.toContain("data-agent-confirm")
  const blocked = Primary.Blocked({ label: "Match a column", columnId: "name" })
  expect(draw(h(ReviewImportAction, { ...ready, main: blocked }))).not.toContain("data-agent-confirm")
})

it("disables the button and keeps the in-progress count visible while the import is being written", () => {
  const markup = draw(h(ReviewImportAction, { ...action, importing: true }))
  expect(markup).toContain("Importing 3")
  expect(importButton(markup)).toMatch(turnedOff)
})

it("disables the button and keeps its own words while an import is held and nothing is written", () => {
  const markup = draw(h(ReviewImportAction, { ...action, importHeld: true }))
  expect(markup).toContain("Import 3, skip 2")
  expect(markup).not.toContain("Importing")
  expect(importButton(markup)).toMatch(turnedOff)
})

it("replaces a finished import button with the caller's next step", () => {
  const markup = draw(
    h(ReviewImportAction, {
      ...action,
      main: Primary.Done({ label: "Review finished" }),
      emptyAction: "Choose another file"
    })
  )
  expect(markup).toContain("Review finished")
  expect(markup).toContain("Choose another file")
  expect(markup).not.toContain("data-import-button")
})

it("keeps a download in progress visible after the last excluded row disappears", () => {
  const markup = draw(h(ReviewImportDownload, { held: 0, downloading: true, saveHeld: vi.fn(), narrow: true }))
  expect(markup).toContain('aria-busy="true"')
  expect(markup).toContain("Preparing the CSV")
})

const ready = ReviewRow.make({ id: "r1", line: 2, cells: { name: "Nut" } })
const counts = count(
  viewRows({
    columns: [],
    rows: [ready],
    state: emptyState,
    recheck: O.none(),
    fixable: fixableBy([]),
    rejects: false
  })
)
const tally = { counts, words: defaultReviewWords, readOnly: false, readOnlyNote: undefined, loading: false }

it("says the caller's totals only for rows ready to import on a standalone page", () => {
  const mode = RegionMode.Standalone({ onImport: vi.fn(), totals: [{ label: "Purchase", value: "$12" }] })
  expect(draw(h(ReviewImportTally, { ...tally, mode }))).toContain("1 to import: Purchase $12")
  expect(draw(h(ReviewImportTally, { ...tally, mode, counts: count([]) }))).toBe("")
  expect(draw(h(ReviewImportTally, { ...tally, mode: RegionMode.Embedded() }))).toBe("")
})

it("shows the read-only note inside an embedded review after loading finishes", () => {
  const props = { ...tally, mode: RegionMode.Embedded(), readOnly: true, readOnlyNote: "Order already imported" }
  expect(draw(h(ReviewImportTally, props))).toBe("Order already imported")
  expect(draw(h(ReviewImportTally, { ...props, loading: true }))).toBe("")
})
