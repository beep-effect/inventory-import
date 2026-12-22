/**
 * Both heading cases reach the same provisional outcomes without a shared import.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, vi } from "vitest"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { firstDecisions, itemsOfRow, ruleFixes } from "@inventory/catalog-domain/Review/Review.rules"
import { OfflineMatch } from "@inventory/catalog-web/Match/OfflineMatch.screen"
import { OfflineReview } from "@inventory/catalog-web/Review/OfflineReview.screen"

import { sample, textFile } from "../support/files.ts"
import { stage } from "../support/stage.ts"

vi.hoisted(() => {
  vi.stubGlobal("HTMLElement", class {})
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/", search: "" } })
  )
})
afterAll(() => vi.unstubAllGlobals())

const render = (element: React.ReactElement) => {
  const registry = AtomRegistry.make()
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(RegistryContext, { value: registry }, element))
  registry.dispose()
  return html
}
it.effect(
  "requires SKU for Bin X7 and counts all rows once after matching",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const file = sample("items_clean.csv")
    const clean = yield* stage(file)
    const text = yield* Effect.promise(() => file.text())
    const manual = yield* stage(textFile(Str.replace(text, /^sku,/, "Bin X7,")))
    const match = {
      table: manual,
      revision: 0,
      history: null,
      busy: false,
      editable: true,
      choose: vi.fn(),
      onContinue: vi.fn()
    }
    const choice = MappingChoice.make({ field: "sku", column: O.some(0), by: "Person", at: 1 })
    expect(render(React.createElement(OfflineMatch, { ...match, choices: [] }))).toContain("Match SKU to a column")
    expect(render(React.createElement(OfflineMatch, { ...match, choices: [choice] }))).not.toContain(
      "Match SKU to a column"
    )
    for (const table of [clean, manual]) {
      const choices = table === clean ? [] : [choice]
      const decisions = firstDecisions({ table, choices, mode: ruleFixes, itemsOf: itemsOfRow })
      const html = render(
        React.createElement(OfflineReview, {
          table,
          choices,
          decisions,
          unsaved: O.none(),
          busy: false,
          editable: true,
          history: null,
          edit: vi.fn()
        })
      )
      expect(html).toContain("Ready 25 · Needs a decision 0 · Cannot import 0 · Left out 0 · Already there 0")
      expect(Str.split(html, "Inventory check pending")).toHaveLength(26)
      expect(html).toContain("Quantity on hand for SHH-9574")
      expect(html).toContain('value="3845"')
      expect(html).not.toMatch(/Confirm|Import 25|will be inserted/)
    }
  })
)
