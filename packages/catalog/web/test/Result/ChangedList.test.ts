/**
 * A take-back names the changed items it keeps and counts any beyond the list.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { ChangedList } from "@inventory/catalog-web/Result/ChangedList.component"

it("names each kept item and who changed it when recorded, then counts the rest", () => {
  const items = [
    ChangedItem.make({ sku: "A1", name: "Bolt", changedBy: O.some("Dana"), changedAt: O.none() }),
    ChangedItem.make({ sku: "B2", name: "Nut", changedBy: O.none(), changedAt: O.none() })
  ]
  expect(ReactDOMServer.renderToStaticMarkup(React.createElement(ChangedList, { items, count: 3 }))).toBe(
    '<ul class="mt-1 flex flex-col gap-0.5"><li><span class="font-mono">A1</span> Bolt, changed by Dana</li><li><span class="font-mono">B2</span> Nut, changed since</li><li>and 1 more</li></ul>'
  )
})
