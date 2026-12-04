/**
 * The review draws warnings and held-confirm feedback above the rows.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import * as React from "react"
import { vi } from "vitest"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { draftOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { HeldBack } from "@inventory/catalog-web/Draft/values/HeldBack.value"
import { importTableOf, importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { ReviewBody } from "@inventory/catalog-web/Review/ReviewBody.component"
import { settle } from "@inventory/client/TestWorld"
import { TooltipProvider } from "@inventory/ui/components/tooltip"

import { emptyTable, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import type { RenderBodyFailed, RenderFailed } from "../support/render.ts"
import { rendered } from "../support/render.ts"

vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "", createElement: () => ({ getContext: () => null }) })
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/", search: "" } })
  )
})

vi.mock("sonner", () => ({ toast: vi.fn() }))

it.effect(
  "draws the reader's warning before the review and counts the rows read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const view = viewAt({ revision: 1 })
    const table = StagedTable.make({
      ...emptyTable,
      notes: [{ kind: "BlankRows", level: "Warning", message: "Check the skipped rows.", rows: [] }]
    })
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: { imports: { get: () => Effect.succeed(view), table: () => Effect.succeed(table) } }
    })
    registry.mount(importViewOf(view.id))
    registry.mount(importTableOf(view.id))
    yield* settle
    const html = yield* rendered(
      React.createElement(
        RegistryContext,
        { value: registry },
        React.createElement(TooltipProvider, {
          children: React.createElement(ReviewBody, { view, table, canImport: true })
        })
      )
    )
    expect(html).toMatch(/Check this before you import.*Check the skipped rows.*Review items.csv.*0 rows read/s)
  })
)

it.effect(
  "draws the held-confirm alert above the review while the newer version loads",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const view = viewAt({ revision: 1 })
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: { imports: { get: () => Effect.succeed(view), table: () => Effect.succeed(emptyTable) } }
    })
    registry.mount(importViewOf(view.id))
    registry.mount(importTableOf(view.id))
    yield* settle
    const draft = draftOf(view.id)
    registry.set(draft, DraftState.State.make({ ...registry.get(draft), heldBack: O.some(HeldBack.make({})) }))

    const html = yield* rendered(
      React.createElement(
        RegistryContext,
        { value: registry },
        React.createElement(TooltipProvider, {
          children: React.createElement(ReviewBody, { view, table: emptyTable, canImport: true })
        })
      )
    )
    expect(html).toMatch(
      /role="alert".*Nothing was imported.*Its newer version is being read; import again once it is shown\..*Review items.csv/s
    )
  })
)
