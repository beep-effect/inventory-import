/**
 * The review while who is signed in is asked again, on the page the app has: one session everything derives from. The
 * step stays drawn and goes on being decided; its saves and its confirm wait for the answer, and go as the member who
 * pressed them or not at all. Anybody else: the page is left, their rows stay kept in this browser for them alone, and
 * the page loaded after it has nothing of theirs. And an import not found asks who is signed in once at most, never in a
 * loop, and is never drawn again from what was read before.
 *
 * @packageDocumentation
 */

import { beforeEach, describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import type { SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { catalogRuntime, fork } from "@inventory/catalog-web/Catalog.runtime"
import { openedOf } from "@inventory/catalog-web/Catalog/Drawn.rules"
import { draftOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { importViewOf, importViewShownOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import {
  draftEventsOf,
  followDraftOf,
  reviewLocalOf,
  shownDecisionsOf
} from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { memberKey, whoIsSignedInAsked } from "@inventory/client/Member.atoms"
import { answersAfter, libraryClockFaked, libraryTimePasses, settle } from "@inventory/client/TestWorld"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { OrganizationId } from "@inventory/kernel/Ids"
import { MemberKey } from "@inventory/kernel/Member"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import type { SaveAnswer } from "../support/catalog.ts"
import { importNo, registryFor, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"

// The browser: its storage, which outlives a page, and the tab's own.
const browser = vi.hoisted(() => {
  const kept: Record<string, string> = {}
  const tab: Record<string, string> = {}
  // The browser's Storage sets the order of its members.
  const storage = (of: Record<string, string>) =>
    ({
      getItem: (key: string) => StorageTwin.getItem(of, key),
      setItem: (key: string, value: string) => {
        of[key] = value
      },
      removeItem: (key: string) => {
        delete of[key]
      },
      key: () => null,
      length: 0
    }) satisfies Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} })
  Object.assign(globalThis, {
    document: Object.assign(new EventTarget(), { visibilityState: "visible" }),
    window: Object.assign(new EventTarget(), {
      location: { pathname: "/", search: "" },
      localStorage: storage(kept),
      sessionStorage: storage(tab)
    })
  })
  return { kept, tab }
})

// Each test is a new browser: a test run again (a retry) never finds what an earlier run of it left kept.
beforeEach(() => {
  for (const key of R.keys(browser.kept)) delete browser.kept[key]
  for (const key of R.keys(browser.tab)) delete browser.tab[key]
})
vi.mock("sonner", () => ({
  toast: Object.assign(() => 0, { dismiss: () => undefined, success: () => 0, loading: () => 0, error: () => 0 })
}))

const responseDelay = "5 millis"

// AtomRegistry.ts:681 and :688 bucket a 20 ms idle TTL on the wall clock, up to the next 10 ms boundary.
const idleSweep = libraryTimePasses("30 millis")

/** Run the pending import response, then the API's scheduled delivery to the screen. */
const importAnswers = settle.pipe(Effect.andThen(TestClock.adjust(responseDelay)), Effect.andThen(settle))

/** Check a stand-in's signal after the event that should have produced it. */
const saw = (event: { readonly signal: Deferred.Deferred<void>; readonly what: string }): Effect.Effect<void> =>
  Effect.sync(() => expect(Deferred.isDoneUnsafe(event.signal), event.what).toBe(true))

const out = decisionFromFlags({ out: true })
const dana = memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })
const marcus = memberOf({ ...memberStart, account: "mem_marcus", id: "mem_marcus" })

/** How a save fails: nobody signed in, or the server's own failure, which may pass. */
type SaveFailure = NotSignedIn | HttpApiError.InternalServerErrorProblem

/** The keys kept for one import's waiting rows, by whose they are. */
const keptOf: {
  (member: string): (id: ImportId) => string[]
  (id: ImportId, member: string): string[]
} = dual(2, (id: ImportId, member: string): string[] =>
  R.keys(R.filter(browser.kept, (_text, key) => Str.includes(`${id}%3Awaiting`)(key) && Str.includes(member)(key)))
)

type Page = {
  readonly session: ReturnType<typeof sessionStandIn>
  readonly server: MutableRef.MutableRef<Server>
  readonly registry: AtomRegistry.AtomRegistry
  readonly saves: ReadonlyArray<{
    readonly payload: SaveRequest
    readonly answer: Deferred.Deferred<SaveAnswer, SaveFailure>
  }>
  readonly commits: ReadonlyArray<unknown>
  readonly drew: ReadonlyArray<string>
  readonly sessionPending: Deferred.Deferred<void>
  readonly reviewDrawn: Deferred.Deferred<void>
  readonly goneDrawn: Deferred.Deferred<void>
  readonly firstSave: Deferred.Deferred<void>
  readonly rowSevenSent: Deferred.Deferred<void>
  readonly twoRowsSent: Deferred.Deferred<void>
  readonly confirmSent: Deferred.Deferred<void>
  readonly onScreen: () => boolean
  readonly decide: (rowId: string) => void
  readonly sent: () => ReadonlyArray<ReadonlyArray<string>>
}
type Server = {
  readonly signedOut: boolean
  readonly view: ImportView
  readonly notFoundIn: O.Option<string>
  readonly reads: number
}

/**
 * A page of the app on one import's review: the server answers a save as the test says. Every runtime it binds keeps the
 * clock of the `it.effect` test that opens it.
 */
const page: {
  (who: typeof dana): (id: ImportId) => Effect.Effect<Page, never, Scope.Scope>
  (id: ImportId, who: typeof dana): Effect.Effect<Page, never, Scope.Scope>
} = dual(
  2,
  Effect.fnUntraced(function* (id: ImportId, who: typeof dana): Effect.fn.Return<Page, never, Scope.Scope> {
    const session = sessionStandIn(who)
    const server = MutableRef.make<Server>({
      signedOut: false,
      view: viewAt({ id, revision: 4 }),
      notFoundIn: O.none(),
      reads: 0
    })
    const saves: Array<{ readonly payload: SaveRequest; readonly answer: Deferred.Deferred<SaveAnswer, SaveFailure> }> =
      []
    const commits: Array<unknown> = []
    const sessionPending = yield* Deferred.make<void>()
    const reviewDrawn = yield* Deferred.make<void>()
    const goneDrawn = yield* Deferred.make<void>()
    const firstSave = yield* Deferred.make<void>()
    const rowSevenSent = yield* Deferred.make<void>()
    const twoRowsSent = yield* Deferred.make<void>()
    const confirmSent = yield* Deferred.make<void>()
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: {
        imports: {
          get: () =>
            Effect.suspend(() => {
              server.current = { ...server.current, reads: server.current.reads + 1 }
              const { notFoundIn, view } = server.current
              // Answered 5 ms after it was asked, on the test's clock.
              return answersAfter(responseDelay)(
                O.match(notFoundIn, {
                  onNone: (): Effect.Effect<ImportView, ImportNotFound> => Effect.succeed(view),
                  onSome: (organization) =>
                    Effect.fail(
                      ImportNotFound.make({
                        detail: ReviewFailure.cases.MissingImport.make({}),
                        organizationId: OrganizationId.make(organization)
                      })
                    )
                })
              )
            }),
          decide: (request: { readonly payload: SaveRequest }) =>
            Effect.suspend((): Effect.Effect<SaveAnswer, SaveFailure> => {
              const answer = Deferred.makeUnsafe<SaveAnswer, SaveFailure>()
              saves.push({ payload: request.payload, answer })
              Deferred.doneUnsafe(firstSave, Effect.void)
              if (R.has(request.payload.set, "row-7")) Deferred.doneUnsafe(rowSevenSent, Effect.void)
              if (A.length(A.flatMap(saves, (save) => R.keys(save.payload.set))) >= 2)
                Deferred.doneUnsafe(twoRowsSent, Effect.void)
              if (server.current.signedOut)
                return Effect.fail(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
              return Deferred.await(answer)
            }),
          commit: (request: { readonly payload: unknown }) =>
            Effect.suspend(() => {
              commits.push(request.payload)
              Deferred.doneUnsafe(confirmSent, Effect.void)
              return Deferred.await(Deferred.makeUnsafe<ImportView>())
            })
        }
      },
      idleTTL: O.some(20),
      signedIn: O.some(session.signedIn),
      asked: O.some(session.asked)
    })
    // The page as it draws: while there is a member it reads the import, and while there is a view to draw the review
    // follows the draft. What was drawn is told in order, each once in a row.
    const drew: Array<string> = []
    const undraw = MutableRef.make(O.none<() => void>())
    const stopDrawing = session.drawn(registry, () => {
      const step: MutableRef.MutableRef<{ readonly leave: O.Option<() => void> }> = MutableRef.make<{
        readonly leave: O.Option<() => void>
      }>({ leave: O.none() })
      const draw = () => {
        const view = openedOf({ read: registry.get(importViewShownOf(id)), isGone: S.is(ImportNotFound) })
        const now = view.gone ? "gone" : O.match(view.data, { onNone: () => "skeleton", onSome: () => "review" })
        if (drew[drew.length - 1] !== now) drew.push(now)
        if (now === "review") {
          step.current = {
            ...step.current,
            leave: O.orElse(step.current.leave, () => O.some(registry.mount(followDraftOf(id))))
          }
          Deferred.doneUnsafe(reviewDrawn, Effect.void)
        } else {
          if (now === "gone") Deferred.doneUnsafe(goneDrawn, Effect.void)
          O.map(step.current.leave, (leave) => leave())
          step.current = { ...step.current, leave: O.none() }
        }
      }
      const stops = [
        registry.mount(reviewLocalOf(id)),
        registry.subscribe(importViewShownOf(id), () => draw()),
        () => O.map(step.current.leave, (leave) => leave())
      ]
      draw()
      const stop = () => {
        undraw.current = O.none()
        A.forEach(stops, (unmount) => unmount())
      }
      undraw.current = O.some(stop)
      return stop
    })
    const stopSession = registry.subscribe(session.asked, (asked) => {
      if (asked && session.times() > 0) Deferred.doneUnsafe(sessionPending, Effect.void)
    })
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        stopSession()
        stopDrawing()
        O.map(undraw.current, (stop) => stop())
      }).pipe(Effect.andThen(settle))
    )
    return {
      session,
      server,
      registry,
      saves,
      commits,
      drew,
      sessionPending,
      reviewDrawn,
      goneDrawn,
      firstSave,
      rowSevenSent,
      twoRowsSent,
      confirmSent,
      onScreen: () => registry.get(draftOf(id)).onScreen,
      decide: (rowId: string) =>
        registry.set(draftEventsOf(id), DraftState.Message.cases.Decided.make({ changes: { [rowId]: O.some(out) } })),
      /** The rows of every save sent, in order. */
      sent: () => A.map(saves, (save) => R.keys(save.payload.set))
    }
  })
)

/** Wait for the scheduled import response and check that the page drew its review. */
const openReview = (t: Page): Effect.Effect<void> =>
  importAnswers.pipe(
    Effect.andThen(saw({ signal: t.reviewDrawn, what: "the review was drawn" })),
    Effect.andThen(Effect.sync(() => expect(t.onScreen()).toBe(true)))
  )

/** Let a session refresh reach the stand-in before answering its pending Deferred. */
const sessionAsked = (options: { readonly page: Page; readonly times: number }): Effect.Effect<void> =>
  settle.pipe(
    Effect.andThen(Effect.sync(() => expect(options.page.session.times()).toBe(options.times))),
    // After a failed answer the atom stays true, so the next refresh is observed by its request count.
    Effect.andThen(saw({ signal: options.page.sessionPending, what: "the session was marked pending" }))
  )

/** A page whose save of row 2 was refused for nobody signed in, so who is signed in is being asked again. */
const askedAgain = Effect.fnUntraced(function* (id: ImportId): Effect.fn.Return<Page, never, Scope.Scope> {
  const t = yield* page(id, dana)
  // The review is drawn once its read has landed; a decision made before that is not the case here.
  yield* openReview(t)
  t.server.current = { ...t.server.current, signedOut: true }
  t.decide("row-2")
  yield* sessionAsked({ page: t, times: 1 })
  expect([t.sent(), t.session.times(), t.registry.get(t.session.asked)]).toEqual([[["row-2"]], 1, true])
  t.server.current = { ...t.server.current, signedOut: false }
  return t
})

describe("the review while who is signed in is asked again", () => {
  it.effect(
    "stays drawn, and what is decided meanwhile waits; the same member's goes once they are known",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The library's wall clock faked, before the page's registry sets a timer of its idle sweep.
      yield* libraryClockFaked
      const t = yield* askedAgain(importNo(91))
      t.decide("row-7")
      yield* idleSweep
      expect([t.onScreen(), t.drew, A.length(t.saves)]).toEqual([true, ["skeleton", "review"], 1])
      yield* t.session.answer(dana)
      yield* importAnswers
      yield* saw({ signal: t.rowSevenSent, what: "row 7 was sent" })
      // The row decided meanwhile goes; the one refused goes once the import's picture has checked it.
      expect([t.onScreen(), t.drew, A.contains(A.flatten(A.drop(t.sent(), 1)), "row-7")]).toEqual([
        true,
        ["skeleton", "review"],
        true
      ])
    })
  )

  it.effect(
    "somebody else: the page is left, nothing of hers is sent, and the page they load has nothing of hers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The library's wall clock faked, before the page's registry sets a timer of its idle sweep.
      yield* libraryClockFaked
      const id = importNo(92)
      const t = yield* askedAgain(id)
      t.decide("row-7")
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.SaveAgain.make({}))
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.ConfirmPressed.make({}))
      yield* idleSweep
      yield* t.session.answer(marcus)
      yield* idleSweep
      expect([t.session.left.times, t.registry.get(memberKey), A.length(t.saves), t.commits]).toEqual([
        1,
        O.some(MemberKey.make("mem_dana/org_prairie")),
        1,
        []
      ])
      expect([A.length(keptOf(id, "mem_dana")), keptOf(id, "mem_marcus")]).toEqual([1, []])
      // Marcus's own page, in the same browser and tab.
      const his = yield* page(id, marcus)
      yield* openReview(his)
      yield* idleSweep
      expect([his.registry.get(shownDecisionsOf(id)), his.saves, A.length(keptOf(id, "mem_dana"))]).toEqual([
        O.some({}),
        [],
        1
      ])
      // Dana signs in again: her rows come back with her page, and are sent.
      const hers = yield* page(id, dana)
      // Her page sends once its reads have landed: waited for. A try that looked too early also left her rows kept, and
      // every further try then failed.
      yield* openReview(hers)
      yield* saw({ signal: hers.twoRowsSent, what: "Dana's two kept rows were sent" })
      expect(A.sort(A.flatten(hers.sent()), Str.Order)).toEqual(["row-2", "row-7"])
    })
  )

  it.effect(
    "not answered: nothing is sent on what the page last knew, and it goes once it is answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The library's wall clock faked, before the page's registry sets a timer of its idle sweep.
      yield* libraryClockFaked
      const t = yield* askedAgain(importNo(93))
      t.decide("row-7")
      yield* t.session.fail()
      yield* idleSweep
      expect([t.onScreen(), A.length(t.saves)]).toEqual([true, 1])
      // Asked again: answered once that question is out, not one already failed.
      const asked = t.session.times()
      t.registry.refresh(t.session.signedIn)
      yield* sessionAsked({ page: t, times: asked + 1 })
      yield* t.session.answer(dana)
      yield* importAnswers
      yield* saw({ signal: t.rowSevenSent, what: "row 7 was sent" })
      expect(A.contains(A.flatten(A.drop(t.sent(), 1)), "row-7")).toBe(true)
    })
  )

  it.effect(
    "a confirm pressed meanwhile is not made until it is known, and then as the member who pressed it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The library's wall clock faked, before the page's registry sets a timer of its idle sweep.
      yield* libraryClockFaked
      const id = importNo(94)
      const t = yield* page(id, dana)
      yield* openReview(t)
      t.registry.refresh(t.session.signedIn)
      yield* sessionAsked({ page: t, times: 1 })
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.ConfirmPressed.make({}))
      yield* idleSweep
      expect([t.registry.get(t.session.asked), t.commits]).toEqual([true, []])
      yield* t.session.answer(dana)
      yield* settle
      yield* saw({ signal: t.confirmSent, what: "Confirm reached the server" })
      expect(A.length(t.commits)).toBe(1)
    })
  )

  it.effect(
    "another organization she chose here: the review of the one left is not drawn there, and nothing is sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The library's wall clock faked, before the page's registry sets a timer of its idle sweep.
      yield* libraryClockFaked
      const id = importNo(95)
      const t = yield* page(id, dana)
      yield* openReview(t)
      t.decide("row-2")
      yield* settle
      yield* saw({ signal: t.firstSave, what: "row 2 was sent" })
      const requiredEntry1 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry1), "expected t.saves[0]")
      yield* Deferred.fail(requiredEntry1.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
      // The failure lands, and the row waits to be sent again.
      yield* settle
      t.session.choose("org_northline")
      t.registry.refresh(t.session.signedIn)
      yield* sessionAsked({ page: t, times: 1 })
      t.server.current = { ...t.server.current, notFoundIn: O.some("org_northline") }
      yield* t.session.answer(
        memberOf({ ...memberStart, id: "mem_dana_northline", organization: "org_northline", account: "mem_dana" })
      )
      yield* importAnswers
      yield* saw({ signal: t.goneDrawn, what: "the import was drawn as gone" })
      yield* idleSweep
      expect([t.session.left.times, t.drew[t.drew.length - 1], A.length(t.saves)]).toEqual([0, "gone", 1])
      expect(A.length(keptOf(id, "mem_dana"))).toBe(1)
    })
  )
})

describe("an import not found while it is open", () => {
  it.effect(
    "removed: says so once, asks nobody who is signed in, and is never drawn again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The library's wall clock faked, before the page's registry sets a timer of its idle sweep.
      yield* libraryClockFaked
      const id = importNo(96)
      const t = yield* page(id, dana)
      yield* openReview(t)
      const { reads } = t.server.current
      t.server.current = { ...t.server.current, notFoundIn: O.some("org_prairie") }
      importViewOf(id).askAgain(t.registry, O.none())
      yield* importAnswers
      yield* idleSweep
      expect([t.drew, t.session.times(), t.server.current.reads - reads]).toEqual([
        ["skeleton", "review", "gone"],
        0,
        1
      ])
    })
  )

  it.effect(
    "in another organization: asked once for each answer that said so, with no loop and no redraw",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The library's wall clock faked, before the page's registry sets a timer of its idle sweep.
      yield* libraryClockFaked
      const id = importNo(97)
      const t = yield* page(id, dana)
      // Read more than a second ago: shown again, it would be asked again behind it.
      yield* openReview(t)
      // Atom.ts:2532 compares the answer's Date.now() timestamp with the library clock.
      yield* libraryTimePasses("1 second")
      const { reads } = t.server.current
      t.server.current = { ...t.server.current, notFoundIn: O.some("org_northline") }
      importViewOf(id).askAgain(t.registry, O.none())
      yield* importAnswers
      yield* sessionAsked({ page: t, times: 1 })
      yield* idleSweep
      yield* t.session.answer(dana)
      yield* settle
      expect([t.drew, t.session.times(), t.server.current.reads - reads]).toEqual([
        ["skeleton", "review", "gone"],
        1,
        1
      ])
      expect(t.registry.get(t.session.asked)).toBe(false)
      // Asked once more, and still not found: what was read before is not drawn meanwhile.
      importViewOf(id).askAgain(t.registry, O.none())
      yield* importAnswers
      yield* idleSweep
      expect(t.session.times()).toBe(1)
      expect(t.drew).toEqual(["skeleton", "review", "gone"])
    })
  )
})

it.effect(
  "closing the timed fixture interrupts pending work in every runtime",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const id = importNo(98)
    const directId = importNo(99)
    const started = yield* Deferred.make<void>()
    const atomStopped = yield* Deferred.make<void>()
    const callStopped = yield* Deferred.make<void>()
    const pageStopped = yield* Deferred.make<void>()
    const callsStarted = yield* Deferred.make<void>()
    const pageStarted = yield* Deferred.make<void>()
    const registry = yield* Effect.scoped(
      Effect.gen(function* () {
        const registry = yield* registryOnTestClock({
          ...registryStart,
          signedIn: O.some(sessionStandIn(dana).signedIn),
          endpoints: {
            imports: {
              get: ({ params }) =>
                params.id === id
                  ? Deferred.succeed(started, undefined).pipe(
                      Effect.andThen(Effect.never),
                      Effect.onInterrupt(() => Deferred.succeed(atomStopped, undefined))
                    )
                  : Deferred.succeed(callsStarted, undefined).pipe(
                      Effect.andThen(Effect.never),
                      Effect.onInterrupt(() => Deferred.succeed(callStopped, undefined))
                    )
            }
          }
        })
        registry.mount(importViewOf(id))
        fork((api) => api.imports.get({ query: { row: [] }, params: { id: directId } }))
        catalogRuntime().runFork(
          Deferred.succeed(pageStarted, undefined).pipe(
            Effect.andThen(Effect.never),
            Effect.onInterrupt(() => Deferred.succeed(pageStopped, undefined))
          )
        )
        yield* settle
        yield* saw({ signal: started, what: "the registry request started" })
        yield* saw({ signal: callsStarted, what: "the catalog call started" })
        yield* saw({ signal: pageStarted, what: "the catalog runtime's fiber started" })
        return registry
      })
    )
    yield* settle
    yield* saw({ signal: callStopped, what: "the catalog call was interrupted" })
    yield* saw({ signal: pageStopped, what: "the catalog runtime's fiber was interrupted" })
    yield* saw({ signal: atomStopped, what: "the registry request was interrupted" })
    expect(registry.getNodes().size).toBe(0)
  })
)

it.live(
  "closing a live catalog fixture interrupts pending page and retry-runtime work and clears the registry",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const started = yield* Deferred.make<void>()
    const stopped = yield* Deferred.make<void>()
    const writeStarted = yield* Deferred.make<void>()
    const writeStopped = yield* Deferred.make<void>()
    const id = importNo(97)
    const registry = yield* Effect.scoped(
      Effect.gen(function* () {
        const registry = yield* registryFor({
          ...registryStart,
          retryWrites: true,
          signedIn: O.some(sessionStandIn(dana).signedIn),
          endpoints: {
            imports: {
              get: () => Effect.succeed(viewAt({ id, revision: 4 })),
              decide: () =>
                Deferred.succeed(writeStarted, undefined).pipe(
                  Effect.andThen(Effect.never),
                  Effect.onInterrupt(() => Deferred.succeed(writeStopped, undefined))
                )
            }
          }
        })
        registry.mount(followDraftOf(id))
        yield* settle
        registry.set(draftEventsOf(id), DraftState.Message.cases.Decided.make({ changes: { "row-2": O.some(out) } }))
        catalogRuntime().runFork(
          Deferred.succeed(started, undefined).pipe(
            Effect.andThen(Effect.never),
            Effect.onInterrupt(() => Deferred.succeed(stopped, undefined))
          )
        )
        yield* saw({ signal: started, what: "the live page work started" })
        yield* saw({ signal: writeStarted, what: "the retry runtime started a draft save" })
        return registry
      })
    )
    yield* saw({ signal: stopped, what: "the live page work was interrupted" })
    yield* saw({ signal: writeStopped, what: "the retry runtime interrupted the draft save" })
    expect(registry.getNodes().size).toBe(0)
  })
)

it.live(
  "disposes pending save and confirm session waits before a later session answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const saveId = importNo(87)
    const confirmId = importNo(88)
    const asked = Atom.make(true)
    const requests: Array<string> = []
    const registry = yield* registryFor({
      ...registryStart,
      idleTTL: O.some(20),
      signedIn: dana.pipe((who) => Atom.make(who), O.some),
      asked: O.some(asked),
      endpoints: {
        imports: {
          get: ({ params }) => Effect.succeed(viewAt({ id: params.id, revision: 4 })),
          decide: () => Effect.sync(() => requests.push("save")).pipe(Effect.andThen(Effect.never)),
          commit: () => Effect.sync(() => requests.push("confirm")).pipe(Effect.andThen(Effect.never))
        }
      }
    })
    registry.mount(followDraftOf(saveId))
    registry.mount(followDraftOf(confirmId))
    yield* settle
    const session = registry.ensureNode(whoIsSignedInAsked)
    const listeners = session.listeners.size
    registry.set(draftEventsOf(saveId), DraftState.Message.cases.Decided.make({ changes: { "row-2": O.some(out) } }))
    registry.set(draftEventsOf(confirmId), DraftState.Message.cases.ConfirmPressed.make({}))
    yield* settle
    expect(registry.get(whoIsSignedInAsked)).toBe(true)
    const { flight } = registry.get(draftOf(saveId))
    assertTrue(O.isSome(flight))
    expect(registry.get(draftOf(confirmId)).confirm).toBe("Out")
    expect(requests).toEqual([])
    expect(session.listeners.size).toBe(listeners + 2)
    yield* catalogRuntime().disposeEffect
    expect(session.listeners.size).toBe(listeners)
    registry.set(asked, false)
    yield* settle
    expect(registry.get(whoIsSignedInAsked)).toBe(false)
    expect(requests).toEqual([])
  })
)
