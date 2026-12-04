/**
 * The undo history behind a review's decisions, kept in this browser per person and import. The rule: it is written
 * with every decision, and used when the review is opened again only while it ends at the decisions the server
 * holds. A change made on another screen since starts a new history from the server's: "Undo last step" must never
 * take back a step that is no longer the last, or bring back decisions somebody else has replaced.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import type { SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ActionNotice } from "@inventory/catalog-domain/Review/values/ActionNotice.value"
import { importViewOf, importViewShownOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { followDraftOf, reviewLocalOf, reviewStateOf } from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { libraryClockFaked, settle, testTime } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"
import { act } from "@inventory/review/Draft/Act.rules"
import { saved } from "@inventory/review/Draft/DraftStart.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import type { SaveAnswer } from "../support/catalog.ts"
import { importNo, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"

/** These rule-only cases declare no drawing columns; the same domain is reused between decisions. */
const reviewColumns: ReadonlyArray<ReviewColumn> = []

// The browser's storage, which outlives a refresh: looked up once when the saved progress is first read. And the tab's
// own storage, which a refresh of the tab keeps: every visit here is a refresh of one tab.
const browser = vi.hoisted(() => {
  const kept: Record<string, string> = {}
  const tab: Record<string, string> = {}
  Object.assign(globalThis, {
    window: {
      localStorage: {
        getItem: (key: string) => StorageTwin.getItem(kept, key),
        setItem: (key: string, value: string) => {
          kept[key] = value
        },
        removeItem: (key: string) => {
          delete kept[key]
        }
      },
      sessionStorage: {
        getItem: (key: string) => StorageTwin.getItem(tab, key),
        setItem: (key: string, value: string) => {
          tab[key] = value
        }
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    }
  })
  // A browser without locks: a refresh here is a page whose old one is gone, and nothing holds the tab's lock.
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} })
  return { kept }
})

/** What the server answers a save with. */
type Saved = SaveAnswer

const out = decisionFromFlags({ out: true })

const memberOf = (member: string) =>
  O.some(
    Member.make({
      id: MemberId.make(member),
      name: DisplayName.make("Dana Whitfield"),
      role: "admin",
      organizationId: OrganizationId.make("org_prairie"),
      organizationName: DisplayName.make("Prairie")
    })
  )

/** The Review step of one import opened in a page of its own: a refresh is another page on the same storage. */
const visitStart: { readonly member: string; readonly saves: "Taken" | "Lost"; readonly reads: "Answered" | "Silent" } =
  { member: "mem_dana", saves: "Taken", reads: "Silent" }

/**
 * The library's wall clock faked, and set to the test's time, for the rest of the test. A visit opens the step on a
 * picture the page gave the import's read, stamped on our clock (`apiNow`: the test's, which stands at 0). `Atom.swr`
 * judges its age with `Date.now()` (`effect/reactivity/Atom.ts:2532`), which on the wall clock makes it decades old:
 * the read would be asked again at once, which a page that has just been given the picture never does. Faked at the
 * test's time, it is as fresh as on the page. Yielded before any visit.
 */
const libraryClockAtTestTime: Effect.Effect<void, never, Scope.Scope> = Effect.andThen(
  libraryClockFaked,
  Effect.flatMap(Clock.currentTimeMillis, (now) => Effect.sync(() => vi.setSystemTime(now)))
)

/** A visit's options, with the test's clock (`testTime`) its page runs on: nothing here waits for real. */
type VisitOptions = typeof visitStart & { readonly time: Layer.Layer<never> }

type Visit = {
  readonly registry: AtomRegistry.AtomRegistry
  readonly sent: ReadonlyArray<SaveRequest>
  readonly open: {
    (decisions: SavedDecisions): (revision: number) => void
    (revision: number, decisions: SavedDecisions): void
  }
  readonly state: () => ReviewState
  readonly run: (action: Action) => ReviewState
}
const visit: {
  (options: VisitOptions): (id: ImportId) => Effect.Effect<Visit, never, Scope.Scope>
  (id: ImportId, options: VisitOptions): Effect.Effect<Visit, never, Scope.Scope>
} = dual(
  2,
  Effect.fnUntraced(function* (id: ImportId, options: VisitOptions): Effect.fn.Return<Visit, never, Scope.Scope> {
    const server: MutableRef.MutableRef<{ readonly revision: number; readonly decisions: SavedDecisions }> =
      MutableRef.make<{ readonly revision: number; readonly decisions: SavedDecisions }>({ revision: 0, decisions: {} })
    const sent: Array<SaveRequest> = []
    const registry = yield* registryOnTime({
      ...registryStart,
      time: options.time,
      endpoints: {
        imports: {
          // A read of the import never answers, unless the test says the server answers it with what it holds.
          get: () =>
            options.reads === "Answered"
              ? Effect.sync(() =>
                  viewAt({ id, revision: server.current.revision, decisions: server.current.decisions })
                )
              : Deferred.await(Deferred.makeUnsafe<ImportView>()),
          // The server takes every save, unless the test says the network loses them: those never answer.
          decide: (request: { readonly payload: SaveRequest }) => {
            sent.push(request.payload)
            if (options.saves === "Lost") return Deferred.await(Deferred.makeUnsafe<Saved>())
            server.current = { ...server.current, revision: server.current.revision + 1 }
            return Effect.succeed({
              revision: server.current.revision,
              changed: true,
              notApplied: [],
              decidedSince: []
            })
          }
        }
      },
      signedIn: memberOf(options.member).pipe((who) => Atom.make(who), O.some)
    })
    return {
      registry,
      sent,
      /** The server's view is in the tab and the step is drawn. */
      open: dual(2, (revision: number, decisions: SavedDecisions): void => {
        server.current = { ...server.current, revision: revision }
        server.current = { ...server.current, decisions: decisions }
        registry.set(importViewOf(id), viewAt({ id, revision, decisions }))
        registry.mount(importViewShownOf(id))
        registry.mount(reviewLocalOf(id))
        registry.mount(followDraftOf(id))
        registry.mount(reviewStateOf(id))
      }),
      state: () => registry.get(reviewStateOf(id)),
      /** The person takes a step on the region. */
      run: (action: Action) => {
        const next = act({
          columns: reviewColumns,
          rows: A.map(["row-2", "row-3"], (rowId, index) => ReviewRow.make({ id: rowId, line: index + 2, cells: {} })),
          state: registry.get(reviewStateOf(id)),
          action,
          recheck: O.none(),
          fixable: () => false,
          rejects: false
        }).state
        registry.set(reviewStateOf(id), next)
        return next
      }
    }
  })
)

const labels = (state: ReviewState) => A.map(state.undo, (step) => step.label)

describe("the undo history kept in the browser", () => {
  it.effect(
    "is written with every decision, and comes back after a refresh while it ends at the server's decisions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockAtTestTime
      const time = yield* testTime
      const id = importNo(60)
      const first = yield* visit(id, { ...visitStart, time })
      first.open(10, {})
      yield* settle
      expect(labels(first.state())).toEqual([])
      first.run({ type: "LeaveOut" as const, rowIds: ["row-2"] })
      const left = first.run({ type: "LeaveOut" as const, rowIds: ["row-3"] })
      yield* settle
      expect(labels(left)).toHaveLength(2)
      // Written to the browser with each step, not when the screen leaves.
      expect(R.keys(browser.kept)).toHaveLength(1)

      // A refresh: another page, the same browser. The server holds the two decisions the person made.
      const again = yield* visit(id, { ...visitStart, time })
      again.open(12, { "row-2": out, "row-3": out })
      yield* settle
      expect(A.map(again.state().undo, (step) => step.notice)).toEqual([
        O.some(ActionNotice.cases.ActionLeftOut.make({ count: 1 })),
        O.some(ActionNotice.cases.ActionLeftOut.make({ count: 1 }))
      ])
      expect(labels(again.state())).toEqual(labels(left))
      // "Undo last step" takes back the last step taken before the refresh.
      const undone = again.run({ type: "Undo" as const })
      expect(R.keys(saved(undone))).toEqual(["row-2"])
    })
  )

  it.effect(
    "is not used when the server's decisions were changed on another screen: a new history starts from them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockAtTestTime
      const time = yield* testTime
      const id = importNo(61)
      const first = yield* visit(id, { ...visitStart, time })
      first.open(10, {})
      yield* settle
      first.run({ type: "LeaveOut" as const, rowIds: ["row-2"] })
      yield* settle

      // Somebody else has since put row 2 back and left row 3 out: the kept history ends somewhere else.
      const again = yield* visit(id, { ...visitStart, time })
      again.open(13, { "row-3": out })
      yield* settle
      expect(labels(again.state())).toEqual([])
      expect(R.keys(saved(again.state()))).toEqual(["row-3"])
    })
  )

  it.effect(
    "does not decide what comes back: rows the server never took come back over what it holds, and are sent again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockAtTestTime
      const time = yield* testTime
      const id = importNo(63)
      // The network loses the save: row 2 is on the screen, kept in this browser, and not on the server.
      const first = yield* visit(id, { ...visitStart, saves: "Lost", time })
      first.open(10, {})
      yield* settle
      first.run({ type: "LeaveOut" as const, rowIds: ["row-2"] })
      yield* settle
      expect(first.sent).toEqual([{ madeOn: { "row-2": 10 }, over: {}, set: { "row-2": out }, clear: [] }])

      // A refresh. Somebody else has left row 3 out meanwhile: the server holds that, and not row 2.
      const again = yield* visit(id, { ...visitStart, reads: "Answered", time })
      again.open(13, { "row-3": out })
      yield* settle
      // Both are on the screen: what the server holds, with the person's waiting row over it.
      expect(R.keys(saved(again.state()))).toEqual(["row-2", "row-3"])
      // And the row is sent again as the person's decision, made on the revision it was made on, as one that waited:
      // written only over what the server may hold of it (nothing, when it was decided, or itself: the save that was
      // out when the page went). The server judges it.
      expect(again.sent).toEqual([
        { madeOn: { "row-2": 10 }, over: { "row-2": [O.none(), O.some(out)] }, set: { "row-2": out }, clear: [] }
      ])
      yield* settle
      // The server took it: nothing of it waits in this browser any more.
      expect(A.filter(R.keys(browser.kept), Str.includes("waiting"))).toEqual([])
    })
  )

  it.effect(
    "is one person's: another member opening the same import in this browser starts with none of the undo history (the waiting rows: KeptRows.test.ts)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockAtTestTime
      const time = yield* testTime
      const id = importNo(62)
      const first = yield* visit(id, { ...visitStart, time })
      first.open(10, {})
      yield* settle
      first.run({ type: "LeaveOut" as const, rowIds: ["row-2"] })
      yield* settle

      const other = yield* visit(id, { ...visitStart, member: "mem_lee", time })
      other.open(11, { "row-2": out })
      yield* settle
      expect(labels(other.state())).toEqual([])
      expect(R.keys(saved(other.state()))).toEqual(["row-2"])
    })
  )
})
