/**
 * The Result step left open while the items are written: the line that the wait is a problem on our side appears on the
 * page that is already drawn, by itself, with nothing around it drawn again.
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
import * as TestClock from "effect/testing/TestClock"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterAll, vi } from "vitest"

import { writing } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { resultAnswerOf } from "@inventory/catalog-web/Result/ResultRead.atoms"
import { ResultWriting } from "@inventory/catalog-web/Result/ResultWriting.component"
import { settle } from "@inventory/client/TestWorld"

import { importId, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { resultModelWith } from "../support/resultModel.ts"

vi.hoisted(() => {
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }))
})
afterAll(() => vi.unstubAllGlobals())

const said = "This is taking longer than it should because of a problem on our side."

it.effect(
  "an open page says after an hour that the wait is a problem on our side, without being drawn again",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const importedAt = yield* DateTime.now
    const confirmed = { importedBy: "Dana Whitfield", importedAt }
    const model = yield* resultModelWith({ counts: Effect.succeed(writing(confirmed)), pages: [] })
    const registry = yield* registryOnTestClock({
      ...registryStart,
      model: O.some(model.client),
      endpoints: { imports: { get: () => Effect.succeed(viewAt({ change: 4, status: "Imported" })) } }
    })
    registry.mount(resultAnswerOf(importId))
    const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        ReactDOM.flushSync(() => root.unmount())
        document.body.replaceChildren()
      })
    )
    const step = React.createElement(ResultWriting, { importId, fileName: "items.csv", confirmed: O.some(confirmed) })
    ReactDOM.flushSync(() => root.render(React.createElement(RegistryContext.Provider, { value: registry }, step)))
    yield* TestClock.adjust("59 minutes")
    yield* settle
    expect(document.body.textContent).toContain("The items from items.csv are being written.")
    expect(document.body.textContent).not.toContain(said)
    yield* TestClock.adjust("2 minutes")
    yield* settle
    // What the line's atom told React is drawn now rather than when React next finds the time.
    ReactDOM.flushSync(() => {})
    expect(document.body.textContent).toContain(said)
  })
)
