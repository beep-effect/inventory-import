/**
 * The Matched column tells how each field got its column, including a field with no match.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import * as React from "react"
import { vi } from "vitest"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
import { MatchStep } from "@inventory/catalog-web/Match/MatchStep.screen"

import { emptyTable, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import type { RenderBodyFailed, RenderFailed } from "../support/render.ts"
import { rendered } from "../support/render.ts"

vi.hoisted(() => {
  vi.stubGlobal("HTMLElement", class {})
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/", search: "" } })
  )
})

const toastModule = vi.hoisted(() => ({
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
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))

it.effect(
  "shows how the SKU, name and description were matched",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: {} })
    const view = viewAt({
      revision: 1,
      mapping: [
        ColumnMatch.cases.Heading.make({
          field: "sku",
          column: ColumnPick.make({ index: 0, header: "SKU", examples: ["A-1"] })
        }),
        ColumnMatch.cases.Person.make({ field: "name", column: O.none() }),
        ColumnMatch.cases.None.make({ field: "description" })
      ]
    })
    const html = yield* rendered(
      React.createElement(
        RegistryContext,
        { value: registry },
        React.createElement(MatchStep, { view, table: emptyTable, canImport: true })
      )
    )
    const labels = Str.match(/(?<=>)(?:By its heading|By a person|Not matched)(?=<)/g)(html)
    expect(labels).toEqual(O.some(["By its heading", "By a person", "Not matched"]))
  })
)
