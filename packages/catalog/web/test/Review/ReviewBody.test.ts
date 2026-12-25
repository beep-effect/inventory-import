/**
 * What the review draws above its rows: the reader's warnings and the held-confirm alert.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import * as React from "react"
import { vi } from "vitest"

import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { HeldBack } from "@inventory/catalog-web/Draft/values/HeldBack.value"
import { NotImportedYet } from "@inventory/catalog-web/Review/NotImportedYet.component"
import { ReaderWarnings } from "@inventory/catalog-web/Review/ReaderWarnings.component"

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
  "draws the reader's warning to check before importing",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const table = StagedTable.make(
      Struct.assign(emptyTable, {
        notes: [{ kind: "BlankRows", level: "Warning", message: "Check the skipped rows.", rows: [] }]
      } as const)
    )
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: { imports: {} } })
    const html = yield* rendered(
      React.createElement(RegistryContext, { value: registry }, React.createElement(ReaderWarnings, { table }))
    )
    expect(html).toMatch(/Check this before you import.*Check the skipped rows/s)
  })
)

it.effect(
  "draws the held-confirm alert while the newer version loads",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: { imports: {} } })
    const html = yield* rendered(
      React.createElement(
        RegistryContext,
        { value: registry },
        React.createElement(NotImportedYet, { why: O.some(HeldBack.make({})), replacing: [] })
      )
    )
    expect(html).toMatch(
      /role="alert".*Nothing was imported.*Its newer version is being read; import again once it is shown\./s
    )
  })
)

it.effect.each([
  { refused: "a stored item changed, lists what importing", samePlace: true, listed: true },
  {
    refused: "the import changed and no newer picture came, does not list what importing",
    samePlace: false,
    listed: false
  }
])(
  "a confirm not made because $refused would replace",
  Effect.fnUntraced(function* ({
    samePlace,
    listed
  }): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: { imports: {} } })
    const why = HeldBack.make({ read: true, said: O.some("The server's own words."), samePlace })
    const html = yield* rendered(
      React.createElement(
        RegistryContext,
        { value: registry },
        React.createElement(NotImportedYet, { why: O.some(why), replacing: ["SHH-9574: Name differs"] })
      )
    )
    expect(html).toMatch(/role="alert".*own words\./s)
    expect([/Importing would replace:/.test(html), /SHH-9574: Name differs/.test(html)]).toEqual([listed, listed])
  })
)

it.effect(
  "reads an import response from before the routing field as not legacy",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const wire = yield* ImportView.encodeEffect(viewAt({ revision: 1, legacyReview: true }))
    const previous = yield* ImportView.decodeEffect(Struct.omit(wire, ["legacyReview"]))
    expect(previous.legacyReview).toBe(false)
  })
)
