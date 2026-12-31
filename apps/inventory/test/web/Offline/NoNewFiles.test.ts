/**
 * The page of a browser that takes no new files, drawn in a browser's document: when its link takes the keyboard's
 * focus.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"

import { View, localRegistry, questionLeft } from "../../../src/web/Offline/Offline.runtime.ts"
import { WorkspacePage } from "../../../src/web/Offline/WorkspacePage.component.tsx"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import { preparedRow } from "../support/preparedRecord.ts"

const drawn = Effect.gen(function* (): Effect.gen.Return<() => void, never, Scope.Scope> {
  const row = Prepared.make(Struct.assign(preparedRow, { file: O.none(), revision: O.none(), pending: 0 }))
  const deadline = yield* DateTime.now
  const access = { row, deadline, editable: true, paused: false, feed: false, noNewFiles: true }
  const nothing = { asks: O.none(), draft: O.none(), message: O.none(), retry: O.none() }
  const state = View.Workspace({ access, ...nothing, lastSaveOnly: false, busy: false })
  const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      ReactDOM.flushSync(() => root.unmount())
      document.body.replaceChildren()
      localRegistry.set(questionLeft, false)
    })
  )
  const page = () => React.createElement(WorkspacePage, { state })
  return () =>
    ReactDOM.flushSync(() => root.render(React.createElement(RegistryContext, { value: localRegistry }, page())))
})
const focusedText = () => O.map(O.fromNullishOr(document.activeElement), (element) => element.textContent)

// Breaks when the link has no ref, or is asked for the focus by an attribute that a link does not follow.
it.effect(
  "gives the link the keyboard's focus after a question was left, once",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const draw = yield* drawn
    localRegistry.set(questionLeft, true)
    draw()
    expect(focusedText()).toEqual(O.some("Import online"))
    // Breaks when the page is not told that the focus arrived: each later drawing would take it again.
    expect(localRegistry.get(questionLeft)).toBe(false)
  })
)

// Breaks when the wish for the focus is read only as the link appears: a file can be gone before its removal is told.
it.effect(
  "gives the link the focus where the question is left after the page was drawn",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const draw = yield* drawn
    draw()
    localRegistry.set(questionLeft, true)
    expect(focusedText()).toEqual(O.some("Import online"))
    expect(localRegistry.get(questionLeft)).toBe(false)
  })
)

// Breaks when the link takes the focus of a person who only opened the page.
it.effect(
  "leaves the focus alone where no question was left",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const draw = yield* drawn
    draw()
    expect(document.activeElement).toBe(document.body)
  })
)
