/**
 * A cell of the offline review while a person types into it, drawn in a browser's document. The page must hear of the
 * text before the cell is left, for it holds the draft back meanwhile.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterAll, vi } from "vitest"

import { InventoryCopy } from "@inventory/catalog-web/Review/OfflineComparison.rules"
import type { TypedCell } from "@inventory/catalog-web/Review/OfflineReview.screen"
import { OfflineReview } from "@inventory/catalog-web/Review/OfflineReview.screen"

import { textFile } from "../support/files.ts"
import { stage } from "../support/stage.ts"

vi.hoisted(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }))
})
afterAll(() => vi.unstubAllGlobals())

const h = React.createElement

const oneRow = "sku,name,category,uom,unit_cost,quantity_on_hand\nSHH-9574,Oak Foam Insert,packaging,EA,12.33,3845\n"

/** A review of one row, its quantity, and everything the screen tells the page, in order. */
const drawn = Effect.gen(function* (): Effect.gen.Return<
  {
    readonly draw: (busy: boolean) => void
    readonly heard: ReadonlyArray<string>
    readonly holds: () => boolean
    readonly leave: () => void
    readonly type: (text: string) => void
    readonly unmount: () => void
  },
  never,
  Scope.Scope
> {
  const table = yield* stage(textFile(oneRow))
  const registry = AtomRegistry.make()
  const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
  const heard: Array<string> = []
  const cells: Array<TypedCell> = []
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      ReactDOM.flushSync(() => root.unmount())
      registry.dispose()
      document.body.replaceChildren()
    })
  )
  const draw = (busy: boolean) =>
    ReactDOM.flushSync(() =>
      root.render(
        h(
          RegistryContext.Provider,
          { value: registry },
          h(OfflineReview, {
            table,
            choices: [],
            decisions: {},
            copy: InventoryCopy.NotOffered(),
            shared: true,
            unsaved: O.none(),
            busy,
            editable: true,
            history: null,
            edit: ({ patch }) => heard.push(`saves ${patch.value}`),
            onType: (cell) => cells.push(cell),
            onLeave: (row) => heard.push(`left ${row}`)
          })
        )
      )
    )
  draw(false)
  const field = document.querySelector('input[aria-label="Quantity on hand for SHH-9574"]')
  assertTrue(field instanceof HTMLInputElement)
  return {
    draw,
    heard,
    holds: () => O.exists(A.last(cells), (cell) => cell.holds()),
    leave: () => field.dispatchEvent(new FocusEvent("focusout", { bubbles: true })),
    type: (text) => {
      // React hears only a value set below its own property.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, text)
      field.dispatchEvent(new Event("input", { bubbles: true }))
    },
    unmount: () => ReactDOM.flushSync(() => root.render(null))
  }
})

// Breaks when the page hears of a typed value only once the cell is left, or of the leaving before the value.
it.effect(
  "tells the page while text is typed, and hands the value over before it says that the cell was left",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { heard, holds, leave, type } = yield* drawn
    expect(holds()).toBe(false)
    type("38")
    expect([holds(), heard]).toEqual([true, []])
    type("3845")
    expect(holds()).toBe(false)
    type("3846")
    leave()
    expect(heard).toEqual(["saves 3846", "left row-2"])
  })
)

// Breaks when a cell the page disabled for its own work counts as left: its text was saved nowhere.
it.effect(
  "holds text in a disabled cell until the cell is gone",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { draw, heard, holds, leave, type, unmount } = yield* drawn
    type("3846")
    draw(true)
    leave()
    expect([holds(), heard]).toEqual([true, []])
    draw(false)
    leave()
    expect(heard).toEqual(["saves 3846", "left row-2"])
    unmount()
    expect(holds()).toBe(false)
  })
)
