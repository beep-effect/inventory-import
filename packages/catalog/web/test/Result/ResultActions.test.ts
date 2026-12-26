/**
 * What the Result step offers next: Fix and Review again go to a person who can import, and the download to everyone.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { constVoid } from "effect/Function"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import { vi } from "vitest"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ResultActions } from "@inventory/catalog-web/Result/ResultActions.component"

import { registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import type { RenderBodyFailed, RenderFailed } from "../support/render.ts"
import { rendered } from "../support/render.ts"

vi.hoisted(() => {
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), { cookie: "", createElement: () => ({ getContext: () => null }) })
  )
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

const drawnIn = (input: { readonly registry: AtomRegistry.AtomRegistry; readonly screen: React.ReactElement }) =>
  rendered(React.createElement(RegistryContext, { value: input.registry }, input.screen))

it.effect(
  "a result offers Fix for its rows not imported, and Review again once taken back, to a person who can import alone",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const rows = [
      RowOutcome.cases.NotImported.make({
        rowNumber: 2,
        part: O.none(),
        sku: "NUT-1",
        name: "Hex nut",
        reason: OutcomeReason.cases.AsWritten.make({ text: "Cost is missing." }),
        decidedBy: DecidedBy.cases.Nobody.make({})
      })
    ]
    const result = ImportResult.make({
      importedBy: "Dana Whitfield",
      importedAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
      ...RowOutcome.Collection.countOutcomes(rows),
      fixed: { rows: 0, cells: 0 },
      rows
    })
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: { imports: {} } })
    const actions = ({ view, canImport }: { readonly view: ImportView; readonly canImport: boolean }) =>
      drawnIn({
        registry,
        screen: React.createElement(ResultActions, {
          view,
          result,
          canImport,
          offered: false,
          ready: false,
          onReopen: constVoid,
          onTakeBack: constVoid
        })
      })
    const imported = yield* actions({ view: viewAt({ revision: 1, status: "Imported" }), canImport: true })
    const takenBack = yield* actions({ view: viewAt({ revision: 1, status: "TakenBack" }), canImport: true })
    expect(imported).toContain("Fix 1 not imported")
    expect(takenBack).toContain("Review again")

    expect(imported).toMatch(/Download .*1.* not imported/)
    const readOnly = yield* actions({ view: viewAt({ revision: 1, status: "Imported" }), canImport: false })
    const goneByViewer = yield* actions({ view: viewAt({ revision: 1, status: "TakenBack" }), canImport: false })
    expect(readOnly).not.toContain("Fix 1 not imported")
    expect(goneByViewer).not.toContain("Review again")
  })
)
