import { describe, expect, it } from "@effect/vitest"
// The person's waiting rows as this browser keeps them, wired: kept under the member who decided them, whoever is
// signed in when the server answers; read for nobody else; erased with a removed import; named, then dropped, when
// the import turns out to be closed; and the question before the page is left, asked wherever the person is while
// rows wait to be sent, never for rows that are only to be named, never once the app itself leaves.
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import type { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { DraftBusy, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { eachNamed, naming } from "@inventory/catalog-web/Draft/DraftNaming.rules"
import { askBeforeLeaving } from "@inventory/catalog-web/Draft/Leaving.atoms"
import { importViewOf, importViewShownOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { removeImportOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { dismissNotice, notices } from "@inventory/catalog-web/Notices/Notices.atoms"
import { noticeSentence } from "@inventory/catalog-web/Notices/Notices.rules"
import {
  dismissTakeBackOf,
  draftEventsOf,
  followDraftOf,
  namingLeftOverOf,
  reviewLinesOf,
  reviewLocalOf,
  rowsLeftOverOf,
  rowsNotSavedOf,
  shownDecisionsOf,
  takeBacksNamedOf
} from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { settle, testTime } from "@inventory/client/TestWorld"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { leavingApp } from "@inventory/ui/Route.data"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import type { SaveAnswer } from "../support/catalog.ts"
import { importNo, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"

// The browser: its storage, which outlives a page, the tab's own storage (every page here is one tab, loaded again),
// and the listeners a page adds to its window. It has no locks: a page loaded again is one whose old page is gone.
const browser = vi.hoisted(() => {
  const kept: Record<string, string> = {}
  const tab: Record<string, string> = {}
  const listeners: Record<string, Array<(event: unknown) => void>> = {}
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} })
  Object.assign(globalThis, {
    window: {
      location: { pathname: "/", search: "" },
      localStorage: {
        getItem: (key: string) => StorageTwin.getItem(kept, key),
        setItem: (key: string, value: string) => {
          kept[key] = value
        },
        removeItem: (key: string) => {
          delete kept[key]
        },
        key: (index: number) => R.keys(kept)[index] ?? null,
        get length() {
          return A.countBy(R.keys(kept), Str.isNonEmpty)
        }
      },
      sessionStorage: {
        getItem: (key: string) => StorageTwin.getItem(tab, key),
        setItem: (key: string, value: string) => {
          tab[key] = value
        }
      },
      addEventListener: (name: string, listener: (event: unknown) => void) => {
        listeners[name] = [...O.match(R.get(listeners, name), { onNone: A.empty, onSome: identity }), listener]
      },
      removeEventListener: (name: string, listener: (event: unknown) => void) => {
        const current = O.match(R.get(listeners, name), { onNone: A.empty, onSome: identity })
        listeners[name] = A.filter(current, (each) => each !== listener)
      }
    }
  })
  return { kept, tab, listeners, said: Array<string>() }
})

// What is said to the person, by title.
vi.mock("sonner", () => ({
  toast: Object.assign((title: string) => browser.said.push(title), {
    dismiss: () => undefined,
    success: () => 0,
    loading: () => 0,
    error: (title: string) => browser.said.push(title)
  })
}))

/** How a test fails a save the server took: a refusal, the server's own failure (which may pass), or a busy draft. */
type SaveFailure = ImportNotFound | HttpApiError.InternalServerErrorProblem | DraftBusy

/** A browser that kept nothing yet: what earlier tests left in its storage is gone. */
const emptyStorage = (): void => {
  for (const key of R.keys(browser.kept)) delete browser.kept[key]
}

/** The page is about to be left: true when something asked the person first. */
const leaving = (): boolean => {
  let asked = false
  for (const listener of O.match(R.get(browser.listeners, "beforeunload"), { onNone: A.empty, onSome: identity })) {
    listener({
      preventDefault: () => {
        asked = true
      }
    })
  }
  return asked
}

const out = decisionFromFlags({ out: true })

it("names each row's alternatives in the order the first alternative arrived", () => {
  const none = O.none()
  const leftOut = O.some(out)
  const named = naming(
    [
      ["row-1", none],
      ["row-2", none],
      ["row-2", leftOut],
      ["row-1", O.some(decisionFromFlags({}))],
      ["row-1", leftOut],
      ["row-2", leftOut]
    ],
    { "row-1": leftOut, "row-3": none }
  )
  expect(eachNamed(named)).toEqual([
    ["row-1", none],
    ["row-2", none],
    ["row-2", leftOut],
    ["row-1", leftOut]
  ])
  expect(named.theirs).toEqual({ "row-1": leftOut })
})

const person: {
  (organizationId: string): (id: string) => O.Option<Member>
  (id: string, organizationId: string): O.Option<Member>
} = dual(2, (id: string, organizationId: string): O.Option<Member> =>
  O.some(
    Member.make({
      id: MemberId.make(id),
      name: DisplayName.make(id),
      role: "admin",
      organizationId: OrganizationId.make(organizationId),
      organizationName: DisplayName.make(organizationId)
    })
  )
)
const dana = person("mem_dana", "org_prairie")

/** Where one member's waiting rows of one import are kept, by this tab (its id is in the tab's own storage). */
const keyOf: {
  (memberId: string, organizationId: string): (id: ImportId) => string
  (id: ImportId, memberId: string, organizationId: string): string
} = dual(3, (id: ImportId, memberId: string, organizationId: string): string => {
  const tab = browser.tab["inventory:tab"]
  assertDefined(tab)
  return progressKey({ organizationId, memberId, screen: `import:${id}:waiting:${tab}` })
})

/**
 * One page of the app, on the shared storage: the server answers each save only when the test says, and refuses it as
 * nobody signed in while `server.signedOut`; a read of the import never answers, unless the import was removed. Asking
 * who is signed in again is counted (`asked`); the test says who is. With `server.askHangs`, the question stays out
 * (`asking` true) until the test answers it. With `session`, who is signed in is the app's own session stand-in
 * (`support/session.ts`), asked and answered by its rules. The page is built on the clock of the `it.effect` test that
 * builds it (`registryOnTime` with the test's time): nothing it does waits for real, and `settle` lets its work run.
 */
const serverStart = { signedOut: false, removed: false, in: "org_prairie", view: O.none<ImportView>() }

type Page = {
  readonly registry: AtomRegistry.AtomRegistry
  readonly saves: ReadonlyArray<{
    readonly payload: SaveRequest
    readonly answer: Deferred.Deferred<SaveAnswer, SaveFailure>
  }>
  readonly commits: ReadonlyArray<ConfirmRequest>
  readonly who: Atom.Writable<O.Option<Member>, O.Option<Member>>
  readonly asking: Atom.Writable<boolean, boolean>
  readonly asked: { readonly times: number }
  readonly open: (view: ImportView) => () => void
  readonly decide: (rowId: string) => void
  readonly answer: {
    (revision: number): (n: number) => Effect.Effect<boolean>
    (n: number, revision: number): Effect.Effect<boolean>
  }
}
const page: {
  (
    signedIn: typeof dana,
    server: MutableRef.MutableRef<{
      readonly signedOut: boolean
      readonly removed: boolean
      /** The organization a read that answers not found looked in: the session's, which another tab may have switched. */
      readonly in: string
      readonly view: O.Option<ImportView>
      readonly askHangs?: boolean
    }>,
    session: O.Option<ReturnType<typeof sessionStandIn>>
  ): (id: ImportId) => Effect.Effect<Page, never, Scope.Scope>
  (
    id: ImportId,
    signedIn: typeof dana,
    server: MutableRef.MutableRef<{
      readonly signedOut: boolean
      readonly removed: boolean
      /** The organization a read that answers not found looked in: the session's, which another tab may have switched. */
      readonly in: string
      readonly view: O.Option<ImportView>
      readonly askHangs?: boolean
    }>,
    session: O.Option<ReturnType<typeof sessionStandIn>>
  ): Effect.Effect<Page, never, Scope.Scope>
} = dual(
  4,
  (
    id: ImportId,
    signedIn: typeof dana,
    server: MutableRef.MutableRef<{
      readonly signedOut: boolean
      readonly removed: boolean
      /** The organization a read that answers not found looked in: the session's, which another tab may have switched. */
      readonly in: string
      readonly view: O.Option<ImportView>
      readonly askHangs?: boolean
    }>,
    session: O.Option<ReturnType<typeof sessionStandIn>>
  ): Effect.Effect<Page, never, Scope.Scope> =>
    Effect.flatMap(
      testTime,
      Effect.fnUntraced(function* (time): Effect.fn.Return<Page, never, Scope.Scope> {
        const saves: Array<{
          readonly payload: SaveRequest
          readonly answer: Deferred.Deferred<SaveAnswer, SaveFailure>
        }> = []
        // The confirms sent; the server never answers one.
        const commits: Array<ConfirmRequest> = []
        const who = Atom.make(signedIn)
        const asking = Atom.make(false).pipe(Atom.keepAlive)
        const asked = { times: 0 }
        const held: MutableRef.MutableRef<{ readonly registry: AtomRegistry.AtomRegistry | undefined }> =
          MutableRef.make<{
            readonly registry: AtomRegistry.AtomRegistry | undefined
          }>({ registry: undefined })
        const registry = yield* registryOnTime({
          ...registryStart,
          time,
          endpoints: {
            imports: {
              get: () =>
                server.current.removed
                  ? Effect.fail(
                      ImportNotFound.make({
                        detail: ReviewFailure.cases.MissingImport.make({}),
                        organizationId: OrganizationId.make(server.current.in)
                      })
                    )
                  : O.match(server.current.view, {
                      onNone: () => Deferred.await(Deferred.makeUnsafe<ImportView>()),
                      onSome: Effect.succeed
                    }),
              decide: (request: { readonly payload: SaveRequest }) =>
                Effect.suspend((): Effect.Effect<SaveAnswer, SaveFailure | NotSignedIn> => {
                  const answer = Deferred.makeUnsafe<SaveAnswer, SaveFailure>()
                  saves.push({ payload: request.payload, answer })
                  if (server.current.signedOut)
                    return Effect.fail(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
                  return Deferred.await(answer)
                }),
              commit: (request: { readonly payload: ConfirmRequest }) =>
                Effect.suspend(() => {
                  commits.push(request.payload)
                  return Deferred.await(Deferred.makeUnsafe<ImportView>())
                }),
              open: () => Effect.succeed(OpenImports.make({ views: [], older: 0 })),
              remove: () => Effect.void
            }
          },
          ...O.match(session, {
            onNone: () => ({
              signedIn: O.some(
                Atom.readable(
                  (get) => get(who),
                  () => {
                    asked.times += 1
                    if (server.current.askHangs === true) held.current.registry?.set(asking, true)
                  }
                )
              ),
              asked: O.some(asking)
            }),
            onSome: (session) => ({ signedIn: O.some(session.signedIn), asked: O.some(session.asked) })
          })
        })
        held.current = { ...held.current, registry: registry }
        return {
          registry,
          saves,
          commits,
          who,
          asking,
          asked,
          /** The Review step is drawn over this view. */
          open: (view: ImportView) => {
            registry.set(importViewOf(id), view)
            registry.mount(importViewShownOf(id))
            registry.mount(reviewLocalOf(id))
            return registry.mount(followDraftOf(id))
          },
          decide: (rowId: string) =>
            registry.set(
              draftEventsOf(id),
              DraftState.Message.cases.Decided.make({ changes: { [rowId]: O.some(out) } })
            ),
          answer: dual(2, (n: number, revision: number): Effect.Effect<boolean> => {
            const requiredEntry1 = A.get(saves, n)
            assertTrue(O.isSome(requiredEntry1), "expected saves[n]")
            return Deferred.succeed(requiredEntry1.value.answer, {
              revision,
              changed: true,
              notApplied: [],
              decidedSince: []
            })
          })
        }
      })
    )
)

describe("the waiting rows this browser keeps", () => {
  it.effect(
    "are cleared under the member who decided them when the save answers after a switch of organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(61)
      const t = yield* page(id, dana, MutableRef.make({ ...serverStart, signedOut: false, removed: false }), O.none())
      t.open(viewAt({ id, revision: 12 }))
      yield* settle
      t.decide("row-31")
      yield* settle
      expect(R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))).toBe(true)
      // Dana picks her other organization before the answer comes.
      t.registry.set(t.who, person("mem_dana", "org_northline"))
      yield* t.answer(0, 13)
      yield* settle
      // The server took the row: nothing of it is kept under her Example Works key, or under the other one.
      expect([
        R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie")),
        R.has(browser.kept, keyOf(id, "mem_dana", "org_northline"))
      ]).toEqual([false, false])
    })
  )

  it.effect(
    "are one member's: another member opening the same import in this browser sends none and shows none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(62)
      const first = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      first.open(viewAt({ id, revision: 4 }))
      yield* settle
      first.decide("row-2")
      yield* settle
      // Dana's save never answers: the row waits, kept for her.
      expect(R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))).toBe(true)
      const other = yield* page(
        id,
        person("mem_lee", "org_prairie"),
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      other.open(viewAt({ id, revision: 4 }))
      yield* settle
      expect([other.saves.length, R.has(browser.kept, keyOf(id, "mem_lee", "org_prairie"))]).toEqual([0, false])
    })
  )

  it.effect(
    "are erased with the import when it is removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(63)
      const t = yield* page(id, dana, MutableRef.make({ ...serverStart, signedOut: false, removed: false }), O.none())
      const view = viewAt({ id, revision: 4, fileName: "a.csv" })
      const leave = t.open(view)
      yield* settle
      t.decide("row-2")
      yield* settle
      leave()
      expect(R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))).toBe(true)
      t.registry.mount(removeImportOf(id))
      t.registry.set(removeImportOf(id), view)
      yield* settle
      expect(R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))).toBe(false)
    })
  )

  it.effect(
    "of an import found closed are sent nowhere, named by the result, and dropped once it has named them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(64)
      const t = yield* page(id, dana, MutableRef.make({ ...serverStart, signedOut: false, removed: false }), O.none())
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* t.answer(0, 5)
      yield* settle
      t.decide("row-3")
      yield* settle
      // Somebody else confirmed it: the view this tab reads next says so.
      t.registry.set(importViewOf(id), viewAt({ id, revision: 6, status: "Imported", decisions: { "row-2": out } }))
      yield* settle
      expect(t.saves.length).toBe(2)
      expect(t.registry.get(rowsLeftOverOf(id))).toEqual(
        O.some({ rows: { "row-3": O.some(out) }, beside: {}, theirs: {} })
      )
      expect(R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))).toBe(true)
      // The result names them; when it is left, nothing of them is kept.
      const naming = t.registry.mount(namingLeftOverOf(id))
      yield* settle
      naming()
      yield* settle
      expect([t.registry.get(rowsLeftOverOf(id)), R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))]).toEqual([
        O.none(),
        false
      ])
    })
  )
})

describe("the question before the page is left", () => {
  it.effect(
    "is asked while rows wait to be sent, wherever the person is, and not once the app leaves on purpose",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(65)
      const t = yield* page(id, dana, MutableRef.make({ ...serverStart, signedOut: false, removed: false }), O.none())
      t.registry.mount(askBeforeLeaving)
      const leave = t.open(viewAt({ id, revision: 4 }))
      yield* settle
      expect(leaving()).toBe(false)
      t.decide("row-2")
      yield* settle
      expect(leaving()).toBe(true)
      // The person goes to the Items page: the rows still wait, and the question still comes.
      leave()
      yield* settle
      expect(leaving()).toBe(true)
      // A sign-out leaves the page on purpose: nothing asks after the session has ended.
      for (const listener of O.match(R.get(browser.listeners, leavingApp), { onNone: A.empty, onSome: identity }))
        listener({})
      expect(leaving()).toBe(false)
    })
  )

  it.effect(
    "is not asked for rows that are only to be named: they are never sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(66)
      const t = yield* page(id, dana, MutableRef.make({ ...serverStart, signedOut: false, removed: false }), O.none())
      t.registry.mount(askBeforeLeaving)
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* settle
      expect(leaving()).toBe(true)
      t.registry.set(importViewOf(id), viewAt({ id, revision: 5, status: "Imported" }))
      yield* settle
      expect([O.isSome(t.registry.get(rowsLeftOverOf(id))), leaving()]).toEqual([true, false])
      expect(A.length(t.saves)).toBe(1)
    })
  )

  it.effect(
    "is not asked for rows of an import removed meanwhile: they are erased at page start",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(67)
      const first = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      first.open(viewAt({ id, revision: 4 }))
      yield* settle
      first.decide("row-2")
      yield* settle
      expect(R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))).toBe(true)
      // A colleague removes the import; the page is loaded again.
      browser.listeners["beforeunload"] = []
      const again = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: true }),
        O.none()
      )
      again.registry.mount(askBeforeLeaving)
      yield* settle
      expect([leaving(), R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))]).toEqual([false, false])
    })
  )
})

describe("rows that wait after a save refused for nobody signed in (G3)", () => {
  it.effect(
    "wait, kept under the member who decided them; are never sent as whoever signs in next; and go once that member is signed in again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(68)
      const server: MutableRef.MutableRef<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }> = MutableRef.make<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }>({
        ...serverStart,
        signedOut: true,
        removed: false,
        view: O.some(viewAt({ id, revision: 4 }))
      })
      const t = yield* page(id, dana, server, O.none())
      const leave = t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* settle
      // Through the runner: the server's refusal is not a refusal of the row. Nothing is on hold, the row waits, kept
      // under Dana's key, and who is signed in is asked again (the tab then shows the sign-in page).
      expect([
        A.length(t.saves),
        t.registry.get(reviewLinesOf(id)),
        t.registry.get(rowsNotSavedOf(id)),
        R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie")),
        t.asked.times
      ]).toEqual([1, {}, 1, true, 1])
      // Signed out: the workspace goes. Marcus signs in on this page, and opens the import.
      leave()
      t.registry.set(t.who, O.none())
      yield* settle
      server.current = { ...server.current, signedOut: false }
      t.registry.set(t.who, person("mem_marcus", "org_prairie"))
      const asMarcus = t.open(viewAt({ id, revision: 4 }))
      yield* settle
      // Nothing of Dana's is sent as Marcus, or kept under his key; hers stays kept for her.
      expect([
        A.length(t.saves),
        R.has(browser.kept, keyOf(id, "mem_marcus", "org_prairie")),
        R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))
      ]).toEqual([1, false, true])
      // Dana signs in again and opens the import: the picture the step reads checks the row, and it is sent.
      asMarcus()
      t.registry.set(t.who, O.none())
      yield* settle
      t.registry.set(t.who, dana)
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      expect(A.map(t.saves, (save) => R.keys(save.payload.set))).toEqual([["row-2"], ["row-2"]])
    })
  )
})

/** Two take-backs of one match, as the view carries them, read through the contract's schema. */
const taken = [
  MatchTakeBack.make({
    matched: O.none(),
    reads: O.none(),
    saved: O.none(),
    revision: 5,
    by: "Marcus",
    field: "sku",
    kind: "Stored",
    count: 2,
    rows: [RowId.make("row-4"), RowId.make("row-9")]
  }),
  MatchTakeBack.make({
    matched: O.none(),
    reads: O.none(),
    saved: O.none(),
    revision: 5,
    by: "Marcus",
    field: "sku",
    kind: "Twin",
    count: 1,
    rows: [RowId.make("row-10")]
  })
]

describe("what a match took back from saved decisions", () => {
  it.effect(
    "is named from the view until the person dismisses it; the dismissal is kept per person and import in this browser",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(70)
      const view = viewAt({ id, revision: 5, takenBack: taken })
      const t = yield* page(id, dana, MutableRef.make({ ...serverStart, signedOut: false, removed: false }), O.none())
      t.open(view)
      t.registry.mount(takeBacksNamedOf(id))
      yield* settle
      expect(t.registry.get(takeBacksNamedOf(id))).toEqual(taken)
      const requiredEntry2 = A.get(taken, 0)
      assertTrue(O.isSome(requiredEntry2), "expected taken[0]")
      t.registry.set(dismissTakeBackOf(id), requiredEntry2.value)
      expect(t.registry.get(takeBacksNamedOf(id))).toEqual([taken[1]])
      // The page loaded again: still dismissed for Dana; named to Lee, who has not dismissed it.
      const again = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      again.open(view)
      again.registry.mount(takeBacksNamedOf(id))
      const lee = yield* page(
        id,
        person("mem_lee", "org_prairie"),
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      lee.open(view)
      lee.registry.mount(takeBacksNamedOf(id))
      yield* settle
      expect([again.registry.get(takeBacksNamedOf(id)), lee.registry.get(takeBacksNamedOf(id))]).toEqual([
        [taken[1]],
        taken
      ])
    })
  )
})

describe("rows on hold and the values seen, through the browser's storage", () => {
  it.effect(
    "come back after a reload: a waiting row the picture shows decided elsewhere meanwhile is on a line with theirs, a refused row keeps its reason, and nothing is sent while they ask",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(69)
      const first = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      first.open(viewAt({ id, revision: 4 }))
      yield* settle
      // Row 3's save is refused; row 2's then fails on the network.
      first.decide("row-3")
      yield* settle
      const requiredEntry3 = A.get(first.saves, 0)
      assertTrue(O.isSome(requiredEntry3), "expected first.saves[0]")
      yield* Deferred.fail(
        requiredEntry3.value.answer,
        ImportNotFound.make({
          detail: ReviewFailure.cases.MissingImport.make({}),
          organizationId: OrganizationId.make("org_prairie")
        })
      )
      yield* settle
      first.decide("row-2")
      yield* settle
      const requiredEntry4 = A.get(first.saves, 1)
      assertTrue(O.isSome(requiredEntry4), "expected first.saves[1]")
      yield* Deferred.fail(requiredEntry4.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      const refused = R.get(first.registry.get(reviewLinesOf(id)), "row-3")
      assertTrue(O.isSome(refused))
      // The page is loaded again; Lee has kept row 2 meanwhile (revision 5).
      const kept = decisionFromFlags({ kept: true })
      const later = viewAt({ id, revision: 5, decisions: { "row-2": kept } })
      const again = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: false, view: O.some(later) }),
        O.none()
      )
      again.open(later)
      yield* settle
      const lines = again.registry.get(reviewLinesOf(id))
      expect([R.get(lines, "row-3"), O.map(R.get(lines, "row-2"), (one) => one.theirs)]).toEqual([
        refused,
        O.some(kept).pipe(O.some, O.some)
      ])
      expect(again.saves).toEqual([])
    })
  )
})

const marcus = person("mem_marcus", "org_prairie")
const keptDecision = decisionFromFlags({ kept: true })

describe("a waiting row, whose it is and when it may go, through the runner", () => {
  it.effect(
    "a row that waits is sent with what it may be written over when the step is drawn again, and the server's word that somebody decided it since puts it on a line with theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(71)
      const server: MutableRef.MutableRef<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }> = MutableRef.make<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }>({
        ...serverStart,
        signedOut: false,
        removed: false,
        view: O.some(viewAt({ id, revision: 4 }))
      })
      const t = yield* page(id, dana, server, O.none())
      const leave = t.open(viewAt({ id, revision: 4 }))
      yield* settle
      // Row 2 left out; its save fails on the server: it waits, at revision 4.
      t.decide("row-2")
      yield* settle
      const requiredEntry5 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry5), "expected t.saves[0]")
      yield* Deferred.fail(requiredEntry5.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      // To the Match step: the Review step leaves; the import page keeps the view of revision 4.
      leave()
      yield* settle
      // Lee keeps row 2 meanwhile (revision 5).
      server.current = {
        ...server.current,
        view: O.some(viewAt({ id, revision: 5, decisions: { "row-2": keptDecision } }))
      }
      // Back to Review: the step is drawn again over the view the tab held. Nothing is judged before it goes: the row
      // goes, written only over what the server may hold of it (nothing, when it was decided, or the save that failed).
      t.registry.mount(followDraftOf(id))
      yield* settle
      expect(A.map(t.saves, (save) => save.payload.over)).toEqual([{}, { "row-2": [O.none(), O.some(out)] }])
      // The server holds Lee's decision, which is none of those: it writes nothing, and says so.
      const requiredEntry6 = A.get(t.saves, 1)
      assertTrue(O.isSome(requiredEntry6), "expected t.saves[1]")
      yield* Deferred.succeed(requiredEntry6.value.answer, {
        revision: 5,
        changed: false,
        notApplied: [],
        decidedSince: [DecidedSince.make({ rowId: "row-2", theirs: O.some(keptDecision) })]
      })
      yield* settle
      expect(O.map(R.get(t.registry.get(reviewLinesOf(id)), "row-2"), (one) => one.theirs)).toEqual(
        O.some(keptDecision).pipe(O.some, O.some)
      )
      expect(A.length(t.saves)).toBe(2)
    })
  )

  it.effect(
    "a confirm pressed by someone else signed in on this page never carries the rows of the member who decided them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(72)
      // The import, as the server answers it for whoever is signed in.
      const t = yield* page(
        id,
        dana,
        MutableRef.make({
          ...serverStart,
          signedOut: false,
          removed: false,
          view: O.some(viewAt({ id, revision: 4 }))
        }),
        O.none()
      )
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* settle
      const requiredEntry7 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry7), "expected t.saves[0]")
      yield* Deferred.fail(requiredEntry7.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      // Marcus signs in on this page, and presses the confirm on a screen that still shows Dana's row 2 left out.
      t.registry.set(t.who, marcus)
      yield* settle
      browser.said.length = 0
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.ConfirmPressed.make({}))
      yield* settle
      // The button said what that screen showed: nothing is confirmed, row 2 is not imported unseen. The screen is
      // drawn again for Marcus (row 2 as the server holds it), and says why.
      expect([t.commits, t.registry.get(shownDecisionsOf(id)), browser.said]).toEqual([
        [],
        O.some({}),
        ["Nothing was imported"]
      ])
      // Dana's row stays kept for her.
      expect(R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))).toBe(true)
      // Marcus presses again, on what he now sees: that is confirmed.
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.ConfirmPressed.make({}))
      yield* settle
      expect(A.map(t.commits, (commit) => [commit.revision, R.keys(commit.set)])).toEqual([[4, []]])
    })
  )

  it.effect(
    "a decision by someone else signed in on this page is made on the picture the screen shows, never on none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(73)
      const t = yield* page(
        id,
        dana,
        MutableRef.make({
          ...serverStart,
          signedOut: false,
          removed: false,
          view: O.some(viewAt({ id, revision: 4 }))
        }),
        O.none()
      )
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* settle
      const requiredEntry8 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry8), "expected t.saves[0]")
      yield* Deferred.fail(requiredEntry8.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      t.registry.set(t.who, marcus)
      yield* settle
      t.decide("row-3")
      yield* settle
      const requiredEntry9 = A.get(t.saves, A.length(t.saves) - 1)
      assertTrue(O.isSome(requiredEntry9), "expected t.saves[A.length(t.saves) - 1]")
      const last = requiredEntry9.value.payload
      expect([R.keys(last.set), last.madeOn]).toEqual([["row-3"], { "row-3": 4 }])
    })
  )

  it.effect(
    "a read of the import that answers not found erases nothing kept: the import may be another organization's now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(74)
      const server = MutableRef.make({ ...serverStart, signedOut: false, removed: false, in: "org_northline" })
      const t = yield* page(id, dana, server, O.none())
      t.open(viewAt({ id, revision: 4 }))
      t.registry.mount(notices)
      yield* settle
      t.decide("row-2")
      yield* settle
      expect(R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))).toBe(true)
      // Another tab switched the session's organization: this one's read of the import answers not found there.
      server.current = { ...server.current, removed: true }
      importViewOf(id).askAgain(t.registry, O.none())
      yield* settle
      // Everything stays, the row and its place on the screen; only who is signed in is asked.
      expect([
        R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie")),
        t.asked.times > 0,
        t.registry.get(shownDecisionsOf(id)),
        t.registry.get(notices)
      ]).toEqual([true, true, O.some({ "row-2": out }), []])
    })
  )

  it.effect(
    "a save answered that the import was too busy waits to be sent again: it is never held as refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(75)
      const t = yield* page(id, dana, MutableRef.make({ ...serverStart, signedOut: false, removed: false }), O.none())
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* settle
      const requiredEntry10 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry10), "expected t.saves[0]")
      yield* Deferred.fail(
        requiredEntry10.value.answer,
        DraftBusy.make({ detail: ReviewFailure.cases.BusyDraft.make({}) })
      )
      yield* settle
      expect([t.registry.get(reviewLinesOf(id)), t.registry.get(rowsNotSavedOf(id))]).toEqual([{}, 1])
    })
  )

  it.effect(
    "rows that wait for their member are said as not sent because someone else is signed in, when someone else is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      browser.said.length = 0
      const id = importNo(76)
      const server: MutableRef.MutableRef<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }> = MutableRef.make<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }>({
        ...serverStart,
        signedOut: false,
        removed: false
      })
      const t = yield* page(id, dana, server, O.none())
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* settle
      const requiredEntry11 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry11), "expected t.saves[0]")
      yield* Deferred.fail(requiredEntry11.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      // Marcus signs in on this page; the import read for him finds Dana's row waiting.
      server.current = { ...server.current, view: O.some(viewAt({ id, revision: 4 })) }
      t.registry.set(t.who, marcus)
      yield* settle
      expect(A.length(t.saves)).toBe(1)
      expect(A.filter(browser.said, (title) => Str.startsWith("Not saved")(title))).toEqual([
        "Not saved yet",
        "Not saved: someone else is signed in"
      ])
    })
  )

  it.effect(
    "the take-backs a person dismissed go with the import when it is removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(77)
      const view = viewAt({ id, revision: 5, takenBack: taken })
      const t = yield* page(id, dana, MutableRef.make({ ...serverStart, signedOut: false, removed: false }), O.none())
      const leave = t.open(view)
      t.registry.mount(takeBacksNamedOf(id))
      yield* settle
      const requiredEntry12 = A.get(taken, 0)
      assertTrue(O.isSome(requiredEntry12), "expected taken[0]")
      t.registry.set(dismissTakeBackOf(id), requiredEntry12.value)
      const key = progressKey({ organizationId: "org_prairie", memberId: "mem_dana", screen: `import:${id}:takenBack` })
      yield* settle
      expect(R.has(browser.kept, key)).toBe(true)
      leave()
      t.registry.mount(removeImportOf(id))
      t.registry.set(removeImportOf(id), view)
      yield* settle
      expect(R.has(browser.kept, key)).toBe(false)
    })
  )

  it.effect(
    "a new owner's rows are kept under their key from the first one, and their own entry this page had not read is taken in, never erased",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(78)
      const server: MutableRef.MutableRef<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }> = MutableRef.make<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }>({
        ...serverStart,
        signedOut: false,
        removed: false,
        view: O.some(viewAt({ id, revision: 4 }))
      })
      // Marcus left row 5 out on this tab earlier; its save failed, and it is kept for him.
      const before = yield* page(id, marcus, server, O.none())
      before.open(viewAt({ id, revision: 4 }))
      yield* settle
      before.decide("row-5")
      yield* settle
      const requiredEntry13 = A.get(before.saves, 0)
      assertTrue(O.isSome(requiredEntry13), "expected before.saves[0]")
      yield* Deferred.fail(requiredEntry13.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      // The page is loaded again: Dana opens the Review step, with nothing of hers pending.
      const t = yield* page(id, dana, server, O.none())
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      // Marcus signs in on the page and leaves row 3 out; its save fails.
      t.registry.set(t.who, marcus)
      yield* settle
      t.decide("row-3")
      yield* settle
      const rowsKept = () =>
        O.exists(R.get(browser.kept, keyOf(id, "mem_marcus", "org_prairie")), Str.includes('"row-3"'))
      const fiveKept = () =>
        O.exists(R.get(browser.kept, keyOf(id, "mem_marcus", "org_prairie")), Str.includes('"row-5"'))
      expect([rowsKept(), fiveKept()]).toEqual([true, true])
      for (const save of t.saves) yield* Deferred.fail(save.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      expect([rowsKept(), fiveKept()]).toEqual([true, true])
      // A reload, as Marcus: both rows come back, and are sent once the import's picture has checked them.
      const again = yield* page(id, marcus, server, O.none())
      again.open(viewAt({ id, revision: 4 }))
      yield* settle
      expect(A.map(again.saves, (save) => A.sort(R.keys(save.payload.set), Str.Order))).toEqual([["row-3", "row-5"]])
    })
  )

  it.effect(
    "a confirm that waited on a save goes as the member who pressed it or not at all, when someone else signed in meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      browser.said.length = 0
      const id = importNo(79)
      const t = yield* page(
        id,
        dana,
        MutableRef.make({
          ...serverStart,
          signedOut: false,
          removed: false,
          view: O.some(viewAt({ id, revision: 4 }))
        }),
        O.none()
      )
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      // Dana leaves row 2 out, and presses the confirm while its save is out: the confirm waits.
      t.decide("row-2")
      yield* settle
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.ConfirmPressed.make({}))
      yield* settle
      // Marcus signs in on this page; then Dana's save answers, and the confirm that waited for it is due.
      t.registry.set(t.who, marcus)
      yield* settle
      yield* t.answer(0, 5)
      yield* settle
      expect([t.commits, A.contains(browser.said, "Not imported: someone else is signed in")]).toEqual([[], true])
    })
  )

  it.effect(
    "while who is signed in is asked again after a save refused for nobody signed in, nothing of the draft is sent: the answer decides",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(80)
      const server: MutableRef.MutableRef<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }> = MutableRef.make<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }>({
        ...serverStart,
        signedOut: true,
        removed: false,
        view: O.some(viewAt({ id, revision: 4 }))
      })
      const session = sessionStandIn(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
      const t = yield* page(id, dana, server, O.some(session))
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* settle
      // Refused for nobody signed in: who is signed in is asked again, and has not answered.
      expect([A.length(t.saves), session.times(), t.registry.get(session.asked)]).toEqual([1, 1, true])
      // The cookie is Marcus's now; the page still says Dana. She presses Save again: the save waits for the answer.
      server.current = { ...server.current, signedOut: false }
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.SaveAgain.make({}))
      yield* settle
      expect(A.length(t.saves)).toBe(1)
      // The answer: Marcus. The page is left, never his; nothing of Dana's goes as him, and her row stays kept for her.
      yield* session.answer(memberOf({ ...memberStart, account: "mem_marcus", id: "mem_marcus" }))
      yield* settle
      expect([
        A.length(t.saves),
        session.left.times,
        R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))
      ]).toEqual([1, 1, true])
    })
  )

  it.effect(
    "a save held while who is signed in is asked again goes once the answer is its member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(81)
      const server: MutableRef.MutableRef<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }> = MutableRef.make<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }>({
        ...serverStart,
        signedOut: true,
        removed: false,
        view: O.some(viewAt({ id, revision: 4 }))
      })
      const session = sessionStandIn(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
      const t = yield* page(id, dana, server, O.some(session))
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* settle
      server.current = { ...server.current, signedOut: false }
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.SaveAgain.make({}))
      yield* settle
      expect(A.length(t.saves)).toBe(1)
      // The answer: Dana is still signed in. The held save goes.
      yield* session.answer(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
      yield* settle
      expect(A.map(t.saves, (save) => R.keys(save.payload.set))).toEqual([["row-2"], ["row-2"]])
    })
  )

  it.effect(
    "a confirm pressed while who is signed in is asked again waits for the answer, and is not made as someone else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(82)
      const server: MutableRef.MutableRef<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }> = MutableRef.make<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }>({
        ...serverStart,
        signedOut: true,
        removed: false,
        view: O.some(viewAt({ id, revision: 4 }))
      })
      const session = sessionStandIn(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
      const t = yield* page(id, dana, server, O.some(session))
      t.open(viewAt({ id, revision: 4 }))
      yield* settle
      t.decide("row-2")
      yield* settle
      server.current = { ...server.current, signedOut: false }
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.ConfirmPressed.make({}))
      yield* settle
      expect(t.commits).toEqual([])
      yield* session.answer(memberOf({ ...memberStart, account: "mem_marcus", id: "mem_marcus" }))
      yield* settle
      expect([t.commits, R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie"))]).toEqual([[], true])
    })
  )
})

describe("an import removed meanwhile (the rows kept for it, named; Benjamin, 2026-11-21)", () => {
  /** What this page says to whoever is signed in, as they read it. */
  const says = (t: Page) => A.map(t.registry.get(notices), noticeSentence)

  it.effect(
    "page start: its kept rows are let go and named, row by row, to the member they belong to, until dismissed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(83)
      const first = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      first.open(viewAt({ id, revision: 4, fileName: "items_messy.csv" }))
      yield* settle
      first.decide("row-31")
      first.decide("row-12")
      yield* settle
      // A colleague removes the import; the page is loaded again.
      browser.listeners["beforeunload"] = []
      const gone = { ...serverStart, signedOut: false, removed: true }
      const again = yield* page(id, dana, MutableRef.make(gone), O.none())
      again.registry.mount(askBeforeLeaving)
      again.registry.mount(notices)
      yield* settle
      const said = [
        {
          title: "items_messy.csv was removed",
          text: "Your decisions on it that were not saved went with it. Row 12: you left out; Row 31: you left out."
        }
      ]
      expect([leaving(), R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie")), says(again)]).toEqual([
        false,
        false,
        said
      ])
      // Not to Marcus, on the same tab; and to Dana again after a reload, until she dismisses it.
      const other = yield* page(id, marcus, MutableRef.make(gone), O.none())
      other.registry.mount(notices)
      const reloaded = yield* page(id, dana, MutableRef.make(gone), O.none())
      reloaded.registry.mount(notices)
      yield* settle
      expect([says(other), says(reloaded)]).toEqual([[], said])
      const requiredEntry14 = A.get(reloaded.registry.get(notices), 0)
      assertTrue(O.isSome(requiredEntry14), "expected reloaded.registry.get(notices)[0]")
      reloaded.registry.set(dismissNotice, requiredEntry14.value)
      const after = yield* page(id, dana, MutableRef.make(gone), O.none())
      after.registry.mount(notices)
      yield* settle
      expect([says(reloaded), says(after)]).toEqual([[], []])
    })
  )

  it.effect(
    "page start: not found in another organization than the rows' erases nothing, and the question before leaving stays",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(84)
      const first = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      first.open(viewAt({ id, revision: 4 }))
      yield* settle
      first.decide("row-2")
      yield* settle
      browser.listeners["beforeunload"] = []
      // Another tab switched the session to Northline after this page's session had answered Prairie.
      const again = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: true, in: "org_northline" }),
        O.none()
      )
      again.registry.mount(askBeforeLeaving)
      again.registry.mount(notices)
      yield* settle
      expect([leaving(), R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie")), says(again)]).toEqual([
        true,
        true,
        []
      ])
    })
  )

  it.effect(
    "while its page is open: what waits and what is on hold is named and let go, and nothing asks before the page is left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      browser.listeners["beforeunload"] = []
      const id = importNo(85)
      const server = MutableRef.make({
        ...serverStart,
        signedOut: false,
        removed: false,
        view: O.some(viewAt({ id, revision: 4, fileName: "items_messy.csv" }))
      })
      const t = yield* page(id, dana, server, O.none())
      t.registry.mount(askBeforeLeaving)
      t.registry.mount(notices)
      t.open(viewAt({ id, revision: 4, fileName: "items_messy.csv" }))
      yield* settle
      // Row 3 is refused (on hold), row 2 waits after a failed save.
      t.decide("row-3")
      yield* settle
      const requiredEntry15 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry15), "expected t.saves[0]")
      yield* Deferred.fail(
        requiredEntry15.value.answer,
        ImportNotFound.make({
          detail: ReviewFailure.cases.MissingImport.make({}),
          organizationId: OrganizationId.make("org_prairie")
        })
      )
      yield* settle
      t.decide("row-2")
      yield* settle
      const requiredEntry16 = A.get(t.saves, 1)
      assertTrue(O.isSome(requiredEntry16), "expected t.saves[1]")
      yield* Deferred.fail(requiredEntry16.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      expect([leaving(), says(t)]).toEqual([true, []])
      const asked = t.asked.times
      server.current = { ...server.current, removed: true }
      importViewOf(id).askAgain(t.registry, O.none())
      yield* settle
      expect([
        leaving(),
        R.has(browser.kept, keyOf(id, "mem_dana", "org_prairie")),
        t.asked.times - asked,
        says(t)
      ]).toEqual([
        false,
        false,
        0,
        [
          {
            title: "items_messy.csv was removed",
            text: "Your decisions on it that were not saved went with it. Row 2: you left out; Row 3: you left out."
          }
        ]
      ])
    })
  )
})

describe("what the runner asks for while nobody looks", () => {
  it.effect(
    "Save again pressed off the review with no picture held reads the import, then sends what waits on it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(91)
      // The import is not read yet: the step is drawn, and the person's row waits with no picture under it.
      const server: MutableRef.MutableRef<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }> = MutableRef.make<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly view: O.Option<ImportView>
        readonly in: string
      }>({
        ...serverStart,
        signedOut: false,
        removed: false
      })
      const t = yield* page(id, dana, server, O.none())
      t.registry.mount(importViewShownOf(id))
      const leave = t.registry.mount(followDraftOf(id))
      yield* settle
      t.decide("row-2")
      yield* settle
      expect(A.length(t.saves)).toBe(0)
      // She goes to another page; the server can be read now; she presses Save again on what was said.
      leave()
      yield* settle
      server.current = { ...server.current, view: O.some(viewAt({ id, revision: 4 })) }
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.SaveAgain.make({}))
      yield* settle
      expect(A.map(t.saves, (save) => save.payload.set)).toEqual([{ "row-2": out }])
    })
  )

  it.effect(
    "not found in another organization than the rows': who is signed in is asked once per answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(92)
      const server: MutableRef.MutableRef<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly in: string
        readonly view: O.Option<ImportView>
      }> = MutableRef.make<{
        readonly signedOut: boolean
        readonly removed: boolean
        readonly in: string
        readonly view: O.Option<ImportView>
      }>({ ...serverStart, signedOut: false, removed: true, in: "org_switched" })
      const t = yield* page(id, dana, server, O.none())
      t.registry.mount(importViewShownOf(id))
      t.registry.mount(followDraftOf(id))
      yield* settle
      expect(t.asked.times).toBe(1)
      // The same answer again (a refresh, the step drawn again): not asked again.
      t.registry.refresh(importViewOf(id))
      yield* settle
      expect(t.asked.times).toBe(1)
      // Not found where the session now looks, another organization again: asked once more.
      server.current = { ...server.current, in: "org_another" }
      t.registry.refresh(importViewOf(id))
      yield* settle
      expect(t.asked.times).toBe(2)
    })
  )

  it.effect(
    "the question before the page is left counts the rows of every organization this tab kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      emptyStorage()
      const id = importNo(93)
      const first = yield* page(
        id,
        dana,
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      first.open(viewAt({ id, revision: 4 }))
      yield* settle
      first.decide("row-2")
      yield* settle
      // The page is loaded again for her in her other organization: the rows kept for Example Works still wait.
      browser.listeners["beforeunload"] = []
      const again = yield* page(
        id,
        person("mem_dana_north", "org_northline"),
        MutableRef.make({ ...serverStart, signedOut: false, removed: false }),
        O.none()
      )
      again.registry.mount(askBeforeLeaving)
      yield* settle
      expect(leaving()).toBe(true)
    })
  )
})
