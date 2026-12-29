/**
 * What a signed-in member is told above whatever page is shown: what became of their unsaved decisions while this tab
 * was away, until they dismiss it; and that who is signed in could not be checked, so nothing is sent until it is. And
 * what the workspace keeps for as long as it is drawn: the browser's question before the page is left.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMStatic from "react-dom/static"
import { vi } from "vitest"

import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { answerAt, failAt, openPage, pageStart, signedInAs } from "../support/page.ts"
import { openRoot, settle, until } from "../support/root.ts"

// Drawn on a server, where no effect runs: what a component mounts is told as it is drawn.
const mounted: Array<unknown> = []
vi.mock("@effect/atom-react", { spy: true })
const loadedReview = vi.hoisted(() => vi.fn(() => ({ ReviewStep: () => "THE REVIEW" })))
vi.mock("@inventory/catalog-web/Review/ReviewStep.screen", loadedReview)
const loadedResult = vi.hoisted(() => vi.fn(() => ({ ResultStep: () => "THE RESULT" })))
vi.mock("@inventory/catalog-web/Result/ResultStep.screen", loadedResult)
// The pages, each by its name: this test is about what is above them.
vi.mock("@inventory/catalog-web/Import/ImportPage.screen", () => ({ ImportPage: () => "THE IMPORT PAGE" }))
vi.mock("@inventory/catalog-web/Items/ItemsPage.screen", () => ({ ItemsPage: () => "THE ITEMS PAGE" }))
vi.mock("@inventory/access-web/People/PeoplePage.screen", () => ({
  PeoplePage: ({ view }: { readonly view: string }) => `THE PEOPLE PAGE ${view}`
}))
vi.mock("@inventory/access-web/Organization/Organization.screen", () => ({
  Organization: () => "THE ORGANIZATION PAGE"
}))
vi.mock("@/Activity/ActivityPage.screen", () => ({ ActivityPage: () => "THE ACTIVITY PAGE" }))

/** Where this tab's notices for Dana are kept, and one: an import of hers was removed while the tab was away. */
const noticesKey = progressKey({
  organizationId: "org_prairie",
  memberId: "mem_dana",
  screen: "notices:1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"
})
const removed =
  `[{"_tag":"Removed","importId":"00000000-0000-4000-8000-000000000001","fileName":"items_messy.csv",` +
  `"rows":{"row-12":null},"beside":{},"at":1764000000000}]`

interface LoadedWorkspace {
  readonly page: ReturnType<typeof openPage>
  readonly registry: AtomRegistry.AtomRegistry
  readonly imports: typeof import("@inventory/catalog-web/Import/Imports.atoms")
  readonly leaving: typeof import("@inventory/catalog-web/Draft/Leaving.atoms")
  readonly member: typeof import("@inventory/client/Member.runtime")
  readonly drawn: Effect.Effect<string>
}

/** A page of the app signed in as Dana, at `at`, with what this browser keeps. */
const load: {
  (kept: Record<string, string>): (at: string) => Effect.Effect<LoadedWorkspace, never, Scope.Scope>
  (at: string, kept: Record<string, string>): Effect.Effect<LoadedWorkspace, never, Scope.Scope>
} = dual(
  2,
  Effect.fnUntraced(function* (
    at: string,
    kept: Record<string, string>
  ): Effect.fn.Return<LoadedWorkspace, never, Scope.Scope> {
    const page = openPage({
      ...pageStart(),
      at,
      kept,
      tab: { "inventory:tab": "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d" }
    })
    vi.resetModules()
    const [root, atomReact, workspace, imports, leaving, member, session] = yield* Effect.all(
      [
        Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
        Effect.promise(() => import("@effect/atom-react")),
        Effect.promise(() => import("../../../src/web/Shell/Workspace.component.tsx")),
        Effect.promise(() => import("@inventory/catalog-web/Import/Imports.atoms")),
        Effect.promise(() => import("@inventory/catalog-web/Draft/Leaving.atoms")),
        Effect.promise(() => import("@inventory/client/Member.runtime")),
        Effect.promise(() => import("@inventory/access-web/Session/Session.atoms"))
      ],
      { concurrency: "unbounded" }
    )
    const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: Layer.empty })
    yield* settle
    answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
    yield* AtomRegistry.getResult(registry, session.session, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const drawn = Effect.suspend(() => {
      mounted.length = 0
      vi.mocked(atomReact.useAtomMount).mockImplementation((atom) => {
        mounted.push(atom)
      })
      return Effect.promise(() =>
        ReactDOMStatic.prerender(
          React.createElement(atomReact.RegistryContext, { value: registry }, React.createElement(workspace.default))
        )
      )
    }).pipe(Effect.flatMap(({ prelude }) => Effect.promise(() => new Response(prelude).text())))
    return { page, registry, imports, leaving, member, drawn }
  })
)

const pages = {
  "/": "THE IMPORT PAGE",
  "/items": "THE ITEMS PAGE",
  "/activity": "THE ACTIVITY PAGE",
  "/people": "THE PEOPLE PAGE people",
  "/people?view=teams": "THE PEOPLE PAGE teams",
  "/people?view=roles": "THE PEOPLE PAGE roles",
  "/people?view=unknown": "THE PEOPLE PAGE people",
  "/organization": "THE ORGANIZATION PAGE"
}

describe("the workspace", () => {
  it.effect(
    "offers the five supplier pages without consuming a session read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* load("/items", {})
      const { purchasingChecking } = yield* Effect.promise(() => import("@inventory/client/Purchasing.atoms"))
      t.registry.mount(purchasingChecking)
      yield* until(() => !t.registry.get(purchasingChecking))
      const html = yield* t.drawn
      for (const view of ["knowledge", "ontology", "purchasing", "lineage", "log"]) {
        expect(html).toContain(`href="/qualification#${view}/RQ-1042"`)
      }
      expect(t.page.asked).toHaveLength(1)
    })
  )

  it.effect(
    "says what became of the member's unsaved decisions above every page, and nothing when there is nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      for (const [at, name] of R.toEntries(pages)) {
        const t = yield* load(at, R.singleton(noticesKey, removed))
        const html = yield* t.drawn
        expect([
          Str.includes(name)(html),
          Str.includes("items_messy.csv was removed")(html),
          Str.includes("Row 12")(html)
        ]).toEqual([true, true, true])
      }
      const t = yield* load("/", {})
      const html = yield* t.drawn
      expect([Str.includes("THE IMPORT PAGE")(html), Str.includes("was removed")(html)]).toEqual([true, false])
    })
  )

  it.effect(
    "says when who is signed in could not be checked, and goes on drawing the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const said = "We could not check that you are still signed in"
      const t = yield* load("/items", {})
      const before = yield* t.drawn
      t.member.askWhoIsSignedIn(t.registry)
      yield* settle
      const asking = yield* t.drawn
      failAt(t.page, 1)
      yield* settle
      const unread = yield* t.drawn
      expect(
        A.map([before, asking, unread], (html) => [Str.includes(pages["/items"])(html), Str.includes(said)(html)])
      ).toEqual([
        [true, false],
        [true, false],
        [true, true]
      ])
    })
  )

  it.effect(
    "keeps the browser's question before the page is left, whatever page is shown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* load("/people", {})
      yield* t.drawn
      expect(A.some(mounted, (atom) => atom === t.leaving.askBeforeLeaving)).toBe(true)
    })
  )
})

it.live(
  "prefetches the named screen and hands off the import's view and staged table, once each",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const path = "/api/v1/imports/00000000-0000-4000-8000-000000000198"
    const review = openPage({ ...pageStart(), at: "/?import=00000000-0000-4000-8000-000000000198&step=review" })
    vi.resetModules()
    const { preload } = yield* Effect.promise(() => import("../../../src/web/Shell/Preload.browser.ts"))
    const { takeEarly } = yield* Effect.promise(() => import("@inventory/client/Early.browser"))
    preload()
    const view = yield* Effect.fromOption(takeEarly(path)).pipe(Effect.orDie)
    const table = yield* Effect.fromOption(takeEarly(`${path}/table`)).pipe(Effect.orDie)
    yield* settle
    expect(A.map(review.asked, (request) => request.path)).toEqual([path, `${path}/table`])
    answerAt(review, 0, "{}", 200)
    answerAt(review, 1, "{}", 200)
    const answers = yield* Effect.all([view, table], { concurrency: 1 }).pipe(Effect.orDie)
    expect(A.map(answers, (response) => response.status)).toEqual([200, 200])
    expect(takeEarly(`${path}/table`)).toEqual(O.none())
    expect(takeEarly(path)).toEqual(O.none())
    yield* Effect.promise(() => vi.dynamicImportSettled())
    expect(loadedReview).toHaveBeenCalledOnce()
    expect(loadedResult).not.toHaveBeenCalled()

    const result = openPage({ ...pageStart(), at: "/?import=00000000-0000-4000-8000-000000000198&step=result" })
    vi.resetModules()
    const reviewOnResult = vi.fn(() => ({ ReviewStep: () => "THE REVIEW" }))
    vi.doMock("@inventory/catalog-web/Review/ReviewStep.screen", reviewOnResult)
    const resultPage = yield* Effect.promise(() => import("../../../src/web/Shell/Preload.browser.ts"))
    const resultRequests = yield* Effect.promise(() => import("@inventory/client/Early.browser"))
    resultPage.preload()
    yield* settle
    expect(A.map(result.asked, (request) => request.path)).toEqual([path, `${path}/table`])
    const resultView = yield* Effect.fromOption(resultRequests.takeEarly(path)).pipe(Effect.orDie)
    answerAt(result, 0, "{}", 200)
    const resultAnswer = yield* resultView.pipe(Effect.orDie)
    expect(resultAnswer.status).toBe(200)
    expect(resultRequests.takeEarly(path)).toEqual(O.none())
    resultRequests.forgetEarly()
    yield* Effect.promise(() => vi.dynamicImportSettled())
    expect(loadedResult).toHaveBeenCalledOnce()
    expect(reviewOnResult).not.toHaveBeenCalled()
    vi.doUnmock("@inventory/catalog-web/Review/ReviewStep.screen")
  })
)
