/**
 * What the page says a prepared browser keeps, before the person chooses, and who is offered it at all. The rule that
 * would hurt if wrong: a browser that keeps the stored costs and vendors must never be offered under words that leave
 * them out.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { changedKey } from "@inventory/access-web/Session/Session.data"
import type { OwnerAccess } from "@inventory/catalog-local/Draft"
import type { MemberKey } from "@inventory/kernel/Member"

import type { Preparation } from "../../../src/web/Offline/Enrollment.browser.ts"
import { indexKey } from "../../../src/web/Offline/Index.data.ts"
import { PrepareAction } from "../../../src/web/Offline/PrepareAction.component.tsx"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import type { Page } from "../support/page.ts"
import { answerAt, failAt, openPage, pageStart, signedInAs } from "../support/page.ts"
import { preparedMember, preparedRow, recordOf } from "../support/preparedRecord.ts"
import { openRoot, settle, until } from "../support/root.ts"

// The files of the offline page come from a build, which this test has none of.
vi.mock("../../../src/web/Offline/Shell.browser.ts", () => ({
  prepareShell: Effect.succeed("/offline-import/shell-new.js"),
  forgetOlderShells: () => Effect.void
}))

const chromium = ["Not A Brand", "Chromium"]

/** The page signed in as Dana, once the site has answered what it offers. */
const preparing = Effect.fnUntraced(function* (answers: { readonly inventory: number }): Effect.fn.Return<{
  readonly before: string
  readonly after: string
}> {
  const page = openPage({ ...pageStart(), brands: chromium })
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
  answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie", offline: true }), 200)
  yield* until(() => O.isSome(registry.get(session.sessionView).actor))
  registry.mount(atoms.browserKeeps)
  yield* until(() => page.asked.length === 2)
  const before = draw()
  expect(page.asked[1]).toMatchObject({ method: "GET", path: "/api/inventory-comparison/available" })
  answerAt(page, 1, "", answers.inventory)
  yield* until(() => !AsyncResult.isInitial(registry.get(atoms.browserKeeps)))
  return { before, after: draw() }
})

const press = "Prepare this browser</button>"
const costs = "stored items, with their costs and vendors"
const unavailable = "Inventory comparisons are unavailable."

it.live(
  "names the stored items, costs and vendors where the site offers the inventory",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { before, after } = yield* preparing({ inventory: 204 })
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
    const { after } = yield* preparing({ inventory: 404 })
    expect(after).toContain(unavailable)
    expect(after).not.toContain(costs)
    expect(after).toContain(press)
  })
)

it.live(
  "offers nothing to press but another check when the site did not say",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { after } = yield* preparing({ inventory: 503 })
    expect(after).not.toContain(press)
    expect(after).not.toContain(unavailable)
    expect(after).toContain("The app could not find out what this browser would keep.")
    expect(after).toContain("Check again")
  })
)

// Breaks when a person is not told, before they press, who will see the file and what is lost with the browser's data.
it.live(
  "says that a file chosen here is shared, and what is lost until then",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { after } = yield* preparing({ inventory: 204 })
    expect(after).toContain("A file you choose from now on is shared with colleagues who can see imports")
    expect(after).toContain("Until your import is shared, the server has no copy to restore")
  })
)

interface Seen {
  /** What the Prepare page and the import page's own link draw. */
  readonly page: string
  readonly link: string
  readonly asked: number
  readonly kept: ReadonlyArray<string>
}

/** The Prepare page and the link at Import, for Dana in a browser with these names and this record. */
const seenBy = Effect.fnUntraced(function* (input: {
  readonly brands: ReadonlyArray<string>
  readonly offline: boolean
  readonly record: O.Option<string>
}): Effect.fn.Return<Seen, never, Scope.Scope> {
  const kept: Record<string, string> = O.match(input.record, {
    onNone: () => ({}),
    onSome: (record) => ({ [indexKey]: record })
  })
  const page = openPage({ ...pageStart(), kept, brands: input.brands })
  vi.resetModules()
  const [root, atomReact, screen, offer, atoms, session] = yield* Effect.all(
    [
      Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
      Effect.promise(() => import("@effect/atom-react")),
      Effect.promise(() => import("../../../src/web/Offline/Prepare.screen.tsx")),
      Effect.promise(() => import("../../../src/web/Shell/OfflineOffer.component.tsx")),
      Effect.promise(() => import("../../../src/web/Offline/Prepare.atoms.ts")),
      Effect.promise(() => import("@inventory/access-web/Session/Session.atoms"))
    ],
    { concurrency: "unbounded" }
  )
  const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: Layer.empty })
  const draw = (part: () => React.ReactNode) =>
    ReactDOMServer.renderToStaticMarkup(
      React.createElement(atomReact.RegistryContext, { value: registry }, React.createElement(part))
    )
  registry.mount(session.sessionView)
  yield* until(() => A.isReadonlyArrayNonEmpty(page.asked))
  answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie", offline: input.offline }), 200)
  yield* until(() => O.isSome(registry.get(session.sessionView).actor))
  const keeps = atoms.wasPreparedOf(preparedMember)
  registry.mount(keeps)
  yield* until(() => !AsyncResult.isInitial(registry.get(keeps)))
  yield* settle
  return {
    page: draw(screen.Prepare),
    link: draw(offer.OfflineOffer),
    asked: page.asked.length,
    kept: R.keys(page.kept)
  }
})

// Breaks when a browser that cannot keep the import is offered the press, or hears nothing of the import that works.
it.live(
  "says in another browser that the online import works, and stores nothing",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const seen = yield* seenBy({ brands: [], offline: true, record: O.none() })
    expect(seen.page).toContain("Offline import works in Chrome, Edge and similar browsers.")
    expect(seen.page).toContain("Importing online works in this one.")
    expect(seen.page).toContain("Stay online")
    expect(seen.page).not.toContain("<button")
    expect(seen.asked).toBe(1)
    expect(seen.kept).toEqual(["signed-in"])
  }, Effect.scoped)
)

// Breaks when the link is drawn for somebody the server would refuse, or is missing for somebody it would not.
it.live(
  "links to the page from Import only where the site offers it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const offered = yield* seenBy({ brands: chromium, offline: true, record: O.none() })
    expect(offered.link).toContain('href="/prepare-offline-import"')
    const refused = yield* seenBy({ brands: chromium, offline: false, record: O.none() })
    expect(refused.link).toBe("")
  }, Effect.scoped)
)

// Breaks when a member who is not offered it can press, or is told that this browser keeps work where it has none.
it.live(
  "says that nothing is stored where it is not offered and the browser was never prepared",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const seen = yield* seenBy({ brands: chromium, offline: false, record: O.none() })
    expect(seen.page).toContain("Importing online works as usual. Nothing was stored on this device.")
    expect(seen.page).not.toContain("<button")
    expect(seen.page).not.toContain("/offline-import/")
    expect(seen.asked).toBe(1)
  }, Effect.scoped)
)

// Breaks when the setting goes off and the person has no way back to the draft this browser still holds.
it.live(
  "leads to the work of a prepared browser where it is no longer offered",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const record = yield* recordOf([preparedRow])
    const seen = yield* seenBy({ brands: chromium, offline: false, record: O.some(record) })
    expect(seen.page).toContain("This browser was prepared earlier and may still keep work.")
    // The record does not say whether a draft is there, nor what this member may do with one.
    expect(seen.page).not.toMatch(/still keeps|send it|remove it/u)
    expect(seen.page).toContain('href="/offline-import/"')
    expect(seen.page).toContain("Get the newest version</button>")
    expect(seen.page).not.toContain(press)
    const clearing = yield* recordOf([Prepared.make(Struct.assign(preparedRow, { clearing: true }))])
    const cleared = yield* seenBy({ brands: chromium, offline: false, record: O.some(clearing) })
    expect(cleared.page).not.toContain("/offline-import/")
    const unreadable = yield* seenBy({ brands: chromium, offline: false, record: O.some("not a record") })
    expect(unreadable.page).toContain('href="/offline-import/"')
  }, Effect.scoped)
)

// Breaks when a failed press does not ask who is signed in: the page goes on saying "Retry" to a person whose session has
// ended, and no retry can help. Or when it does so as after a sign-in, which marks the session as another one: the draft
// would be shut on this device because a download failed.
it.live(
  "asks who is signed in again after the newest version was refused",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const record = yield* recordOf([preparedRow])
    const kept = { [indexKey]: record, [changedKey]: "the session that prepared it" }
    const page = openPage({ ...pageStart(), kept, brands: chromium })
    vi.resetModules()
    const [root, atoms, session] = yield* Effect.all(
      [
        Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
        Effect.promise(() => import("../../../src/web/Offline/Prepare.atoms.ts")),
        Effect.promise(() => import("@inventory/access-web/Session/Session.atoms"))
      ],
      { concurrency: "unbounded" }
    )
    const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: Layer.empty })
    registry.mount(session.sessionView)
    yield* until(() => A.isReadonlyArrayNonEmpty(page.asked))
    answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie", offline: false }), 200)
    yield* until(() => O.isSome(registry.get(session.sessionView).actor))
    registry.mount(atoms.renewBrowser)
    registry.set(atoms.renewBrowser, preparedMember)
    yield* until(() => page.asked.length === 2)
    answerAt(page, 1, "", 401)
    yield* until(() => AsyncResult.isFailure(registry.get(atoms.renewBrowser)))
    yield* settle
    expect(A.map(page.asked, ({ path }) => path)).toEqual([
      "/api/v1/identity/session",
      "/api/auth/offline-import",
      "/api/v1/identity/session"
    ])
    expect(page.kept[changedKey]).toBe("the session that prepared it")
  }, Effect.scoped)
)

// Breaks when a press the site did not grant is explained by words about a lock: nothing was locked, and a browser that
// was never prepared has nothing to open again.
it.live.each<{
  readonly found: string
  readonly record: Effect.Effect<string>
  readonly answers: (page: Page) => void
}>([
  { found: "an open row, no connection", record: recordOf([preparedRow]), answers: failAt(2) },
  { found: "an open row, an error answer", record: recordOf([preparedRow]), answers: answerAt(2, "", 503) },
  { found: "no row, no connection", record: recordOf([]), answers: failAt(2) }
])(
  "says that nothing was changed where the site did not grant the press: $found",
  Effect.fnUntraced(function* ({ answers, record: records }): Effect.fn.Return<void, never, Scope.Scope> {
    const record = yield* records
    const page = openPage({ ...pageStart(), kept: { [indexKey]: record }, brands: chromium })
    vi.resetModules()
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
    const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: Layer.empty })
    registry.mount(session.sessionView)
    yield* until(() => A.isReadonlyArrayNonEmpty(page.asked))
    answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie", offline: true }), 200)
    yield* until(() => O.isSome(registry.get(session.sessionView).actor))
    registry.mount(atoms.browserKeeps)
    yield* until(() => page.asked.length === 2)
    answerAt(page, 1, "", 204)
    yield* until(() => !AsyncResult.isInitial(registry.get(atoms.browserKeeps)))
    registry.mount(atoms.prepareBrowser)
    registry.set(atoms.prepareBrowser, preparedMember)
    yield* until(() => page.asked.length === 3)
    answers(page)
    yield* until(() => AsyncResult.isFailure(registry.get(atoms.prepareBrowser)))
    const drawn = ReactDOMServer.renderToStaticMarkup(
      React.createElement(atomReact.RegistryContext, { value: registry }, React.createElement(screen.Prepare))
    )
    expect(drawn).toContain("Nothing on this device was changed. Check your connection, then try again.")
    expect(drawn).not.toContain("locked on this device")
    expect(drawn).not.toContain("stays locked")
    expect(drawn).toContain(press)
    expect(page.kept[indexKey]).toBe(record)
  }, Effect.scoped)
)

// Breaks when a browser that cannot save anything is called ready, or one that can is not.
it.each<{ readonly saves: OwnerAccess; readonly says: string; readonly not: string }>([
  { saves: "Writing", says: "Ready for offline import", not: "no room" },
  {
    saves: "Reading",
    says: '<h2 class="text-lg font-semibold">Your saved work is open here</h2><p>This device has no room to save.</p>',
    not: "Ready for offline import"
  }
])("says what a prepared browser can do whose storage is $saves", ({ not, saves, says }) => {
  const registry = AtomRegistry.make()
  const access = {
    row: preparedRow,
    deadline: preparedRow.observed,
    editable: true,
    paused: false,
    feed: false,
    noNewFiles: false
  }
  const request = Atom.fn((_: MemberKey) => Effect.succeed<Preparation>({ access, persistent: true, saves }))
  registry.mount(request)
  registry.set(request, preparedMember)
  const drawn = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      RegistryContext,
      { value: registry },
      React.createElement(PrepareAction, { member: preparedMember, label: "Prepare this browser", request })
    )
  )
  expect(drawn).toContain(says)
  expect(drawn).not.toContain(not)
  expect(drawn).toContain("Open offline import</a>")
})
