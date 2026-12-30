/**
 * What the page says a prepared browser keeps, before the person chooses. The rule that would hurt if wrong: a browser
 * that keeps the stored costs and vendors must never be offered under words that leave them out.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { answerAt, openPage, pageStart, signedInAs } from "../support/page.ts"
import { until } from "../support/root.ts"

/** The page signed in as Dana, once the site has answered what it offers. */
const preparing = Effect.fnUntraced(function* (answers: {
  readonly inventory: number
  readonly sharing: number
}): Effect.fn.Return<{
  readonly before: string
  readonly after: string
}> {
  const page = openPage(pageStart())
  vi.resetModules()
  const { ready } = yield* Effect.promise(() => import("../../../src/web/Runtime/Api.runtime.ts"))
  yield* Effect.orDie(ready)
  const [root, atomReact, screen, atoms, session] = yield* Effect.all(
    [
      Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
      Effect.promise(() => import("@effect/atom-react")),
      Effect.promise(() => import("../../../src/web/Offline/Prepare.screen.tsx")),
      Effect.promise(() => import("../../../src/web/Offline/Prepare.atoms.ts")),
      Effect.promise(() => import("@inventory/access-web/Session/Session.atoms"))
    ],
    { concurrency: "unbounded" }
  )
  const registry = root.rootRegistry({ api: Layer.empty })
  const draw = () =>
    ReactDOMServer.renderToStaticMarkup(
      React.createElement(atomReact.RegistryContext, { value: registry }, React.createElement(screen.Prepare))
    )
  registry.mount(session.sessionView)
  yield* until(() => A.isReadonlyArrayNonEmpty(page.asked))
  answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
  yield* until(() => O.isSome(registry.get(session.sessionView).actor))
  registry.mount(atoms.browserKeeps)
  yield* until(() => page.asked.length === 3)
  const before = draw()
  expect(page.asked[1]).toMatchObject({ method: "GET", path: "/api/inventory-comparison/available" })
  expect(page.asked[2]).toMatchObject({ method: "GET", path: "/api/draft-sharing/available" })
  answerAt(page, 1, "", answers.inventory)
  answerAt(page, 2, "", answers.sharing)
  yield* until(() => !AsyncResult.isInitial(registry.get(atoms.browserKeeps)))
  return { before, after: draw() }
})

const press = "Prepare this browser</button>"
const costs = "stored items, with their costs and vendors"
const unavailable = "Inventory comparisons are unavailable."

it.live(
  "names the stored items, costs and vendors where the site offers the inventory",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { before, after } = yield* preparing({ inventory: 204, sharing: 404 })
    expect(before).toContain("Checking what this browser would keep…")
    expect(before).not.toContain(press)
    expect(after).toContain(costs)
    expect(after).not.toContain(unavailable)
    expect(after).toContain(press)
  })
)

it.live(
  "says comparisons are unavailable where the site has no such route",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { after } = yield* preparing({ inventory: 404, sharing: 404 })
    expect(after).toContain(unavailable)
    expect(after).not.toContain(costs)
    expect(after).toContain(press)
  })
)

it.live(
  "offers nothing to press but another check when the site did not say",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { after } = yield* preparing({ inventory: 503, sharing: 404 })
    expect(after).not.toContain(press)
    expect(after).not.toContain(unavailable)
    expect(after).toContain("The app could not find out what this browser would keep.")
    expect(after).toContain("Check again")
  })
)

// Breaks when the page promises that nothing is shared on a site that shares, or the other way round.
it.live(
  "says that the import is shared only where the site offers sharing",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const never = "never shares your work"
    const off = yield* preparing({ inventory: 204, sharing: 404 })
    expect(off.after).toContain(never)
    expect(off.after).toContain("If the browser clears its data, the server has no copy to restore.")
    const on = yield* preparing({ inventory: 204, sharing: 204 })
    expect(on.after).not.toContain(never)
    expect(on.after).not.toContain("If the browser clears its data, the server has no copy to restore.")
    expect(on.after).toContain("Until your import is shared, the server has no copy to restore")
    expect(on.after).toContain("A file you choose from now on is shared with colleagues who can see imports")
  })
)
