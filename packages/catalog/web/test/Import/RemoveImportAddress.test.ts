/**
 * Removing an import while the address names it (its own Upload step, or its review in another tab of the same page):
 * the page leaves that address first, or it would go on asking the server for an import that is gone. An address that
 * names another import, or none, is left as it is.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { importAddress, importInAddress, stepInAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { openImports, removeImportOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { settle, testTime } from "@inventory/client/TestWorld"

import { importNo, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"

// The browser's address and history, as the app's navigation uses them.
const browser = vi.hoisted(() => {
  const at = { pathname: "/", search: "" }
  // The browser's History sets the order: state, title, then the address.
  const go: History["pushState"] = (_state, _title, to) => {
    const url = new URL(String(to), "http://localhost")
    at.pathname = url.pathname
    at.search = url.search
  }
  Object.assign(globalThis, {
    window: {
      location: at,
      history: { pushState: go, replaceState: go },
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    }
  })
  return { at, go }
})
const toastModule = vi.hoisted(() => ({
  toast: Object.assign(() => "1", { dismiss: () => undefined, error: () => "1" }),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))

const here = () => `${browser.at.pathname}${browser.at.search}`

/** Two open imports, on `time`: the test's clock, so nothing here waits for real. */
const worldOn = (time: Layer.Layer<never>) => {
  const first = viewAt({ id: importNo(31), revision: 1, fileName: "a.csv" })
  const second = viewAt({ id: importNo(32), revision: 1, fileName: "b.csv" })
  return registryOnTime({
    ...registryStart,
    time,
    endpoints: {
      imports: {
        open: () => Effect.succeed(OpenImports.make({ views: [first, second], older: 0 })),
        remove: () => Effect.void
      }
    }
  }).pipe(
    Effect.map((registry) => {
      registry.mount(openImports)
      const press = (view: typeof first) => {
        registry.mount(removeImportOf(view.id))
        registry.set(removeImportOf(view.id), view)
        return Effect.exit(AtomRegistry.getResult(registry, removeImportOf(view.id)))
      }
      return { registry, first, second, press }
    })
  )
}

/** The two open imports, on the clock of the `it.effect` test that asks for them. */
const world: ReturnType<typeof worldOn> = Effect.flatMap(testTime, worldOn)

describe("removing an import the address names", () => {
  it.effect(
    "leaves that address for the first screen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      browser.go(null, "", importAddress(t.first.id, "upload"))
      yield* settle
      yield* t.press(t.first)
      expect(here()).toBe("/")
    })
  )

  it.effect(
    "stays on an address that names another import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      const other = importAddress(t.second.id, "review")
      browser.go(null, "", other)
      yield* settle
      yield* t.press(t.first)
      expect(here()).toBe(other)
    })
  )
})

// What an address names: text in `import=` that is no import's id (a link cut short, a typed word) is said to be so
// and never sent to the server; a step that is none of the four names none.
const addressed = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")

describe("the import an address names", () => {
  it("is none, and nothing is wrong, where the address has no import", () => {
    expect(importInAddress(new URLSearchParams(""))).toEqual({ id: O.none(), malformed: false })
  })

  it("is none, and said to be wrong, where the text is no import's id", () => {
    expect(importInAddress(new URLSearchParams("import=0190a5c2-7b1"))).toEqual({ id: O.none(), malformed: true })
    expect(importInAddress(new URLSearchParams("import=hello"))).toEqual({ id: O.none(), malformed: true })
  })

  it("is the import, where the text is its id", () => {
    expect(importInAddress(new URLSearchParams(`import=${addressed}`))).toEqual({
      id: O.some(addressed),
      malformed: false
    })
  })
})

describe("the step an address names", () => {
  it("is one of the four steps, or none", () => {
    expect(stepInAddress(new URLSearchParams("step=review"))).toEqual(O.some("review"))
    expect(stepInAddress(new URLSearchParams("step=bogus"))).toEqual(O.none())
    expect(stepInAddress(new URLSearchParams(""))).toEqual(O.none())
  })
})
