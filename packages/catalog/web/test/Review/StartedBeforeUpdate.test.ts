/**
 * An import started before its file was staged through the model shows a notice in place of the review.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import * as React from "react"
import { vi } from "vitest"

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

it.effect(
  "an import started before an update says to load the file again, and an editor is offered Remove",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const view = viewAt({ revision: 1, legacyReview: true })
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: { imports: {} } })
    const page = (canImport: boolean) =>
      rendered(
        React.createElement(
          RegistryContext,
          { value: registry },
          React.createElement(ReviewStep, { view, table: emptyTable, canImport })
        )
      )
    const editor = yield* page(true)
    expect(editor).toMatch(/started before an update and can no longer be reviewed.*Load items\.csv again.*Remove/s)
    const viewer = yield* page(false)
    expect(viewer).toMatch(/Someone who can import has to load items\.csv again/)
    expect(viewer).not.toMatch(/>Remove</)
  })
)
