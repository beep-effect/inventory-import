/**
 * An import started before its file was staged through the model shows a notice in place of the review, and its result
 * never offers a fix in that review, and offers to open it again only when the import can then be removed.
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
import { ReviewStep } from "@inventory/catalog-web/Review/ReviewStep.screen"

import { emptyTable, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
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
  "an import started before an update says to load the file again, and an editor is offered Remove",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const view = viewAt({ revision: 1, legacyReview: true })
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: { imports: {} } })
    const page = (canImport: boolean) =>
      drawnIn({ registry, screen: React.createElement(ReviewStep, { view, table: emptyTable, canImport }) })
    const editor = yield* page(true)
    expect(editor).toMatch(/started before an update and can no longer be reviewed.*Load items\.csv again.*Remove/s)
    const viewer = yield* page(false)
    expect(viewer).toMatch(/Someone who can import has to load items\.csv again/)
    expect(viewer).not.toMatch(/>Remove</)
  })
)

it.effect(
  "an import from before the update whose items still stand is not told to remove it, since no Remove is offered",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const view = viewAt({ revision: 1, legacyReview: true, createdRows: [2] })
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: { imports: {} } })
    const editor = yield* drawnIn({
      registry,
      screen: React.createElement(ReviewStep, { view, table: emptyTable, canImport: true })
    })
    expect(editor).toContain("Load items.csv again to review it and make your decisions there.")
    expect(editor).not.toContain("Remove")
  })
)

it.effect(
  "the result of an import from before the update never offers Fix, and Review again only when it can be removed",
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
    const actions = (view: ImportView) =>
      drawnIn({
        registry,
        screen: React.createElement(ResultActions, {
          view,
          result,
          canImport: true,
          offered: false,
          ready: false,
          onReopen: constVoid,
          onTakeBack: constVoid
        })
      })
    const imported = yield* actions(viewAt({ revision: 1, status: "Imported" }))
    const takenBack = yield* actions(viewAt({ revision: 1, status: "TakenBack" }))
    expect(imported).toContain("Fix 1 not imported")
    expect(takenBack).toContain("Review again")

    const earlierImported = yield* actions(viewAt({ revision: 1, status: "Imported", legacyReview: true }))
    const removable = yield* actions(viewAt({ revision: 1, status: "TakenBack", legacyReview: true, createdRows: [] }))
    const itemsStand = yield* actions(
      viewAt({ revision: 1, status: "TakenBack", legacyReview: true, createdRows: [2] })
    )
    expect(earlierImported).not.toContain("Fix 1 not imported")
    expect(earlierImported).toMatch(/Download .*1.* not imported/)
    expect(removable).toContain("Review again")
    expect(removable).toContain("View items")
    expect(itemsStand).not.toContain("Review again")
    expect(itemsStand).toContain("View items")
  })
)
