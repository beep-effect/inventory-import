/**
 * The person can read a stored or corrected row's status without its colour or icon.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { RowView } from "@inventory/review/Draft/values/RowView.value"
import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { ReviewWords } from "@inventory/review/Region/values/ReviewWords.value"
import { DecisionTag } from "@inventory/review/Row/DecisionTag.component"

const row = ReviewRow.make({ id: "bolt", line: 2, cells: { name: "Bolt" } })
const cells = totalCells([{ id: "name" }], row.cells)
const fields = { row, cells, original: cells, written: row.cells, marks: {} }

describe("review status pills", () => {
  it("keeps the stored label in visible text, including a caller's translation", () => {
    const view = RowView.cases.Stored.make(fields)
    const standard = ReactDOMServer.renderToStaticMarkup(React.createElement(DecisionTag, { view }))
    expect(standard).toContain(`>${defaultReviewWords.stored}</span>`)
    expect(standard).toContain("bg-secondary text-secondary-foreground flex-none")
    const words = ReviewWords.make({ stored: "Déjà enregistré" })
    const translated = ReactDOMServer.renderToStaticMarkup(React.createElement(DecisionTag, { view, words }))
    expect(translated).toBe(Str.replace(defaultReviewWords.stored, words.stored)(standard))
  })

  it("keeps the rule icon decorative and the decision readable", () => {
    const view = RowView.cases.Ready.make({ ...fields, decided: O.some("Auto") })
    const markup = ReactDOMServer.renderToStaticMarkup(React.createElement(DecisionTag, { view }))
    expect(markup).toContain('aria-hidden="true"')
    expect(markup).toContain(`</svg>${defaultReviewWords.auto}</span>`)
  })
})
