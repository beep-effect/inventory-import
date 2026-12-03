/**
 * A confirm, wired to the import's read and to the server, without the screen. The machine (`Draft.state.ts`) says
 * when a confirm goes and what it carries; what is held here is that the request is that and nothing more (the
 * revision the screen holds, the person's rows not saved yet), that a refusal because the draft moved on writes
 * nothing here either, asks for the newer picture and is said on the screen, and that a confirm the server made puts
 * the result in place and takes the person to it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { vi } from "vitest"

import type { ConfirmRequest, SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { AcceptsTakenBack, AlreadyImported, DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import type { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { draftOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { importViewOf, importViewShownOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import {
  confirmHeldBackOf,
  confirmingImportOf,
  draftEventsOf,
  followDraftOf,
  reviewLocalOf,
  shownDecisionsOf
} from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { settle, testTime } from "@inventory/client/TestWorld"

import { importNo, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"

// The page: where the person is taken, and what is said to them.
const page = vi.hoisted(() => {
  const state = { went: Array<string>(), said: Array<string>() }
  Object.assign(globalThis, {
    window: {
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      location: { pathname: "/", search: "" },
      history: {
        pushState: (_state: unknown, _title: string, to: string) => state.went.push(to),
        replaceState: () => undefined
      }
    }
  })
  return state
})
vi.mock("sonner", () => ({
  toast: Object.assign((title: string) => page.said.push(title), {
    dismiss: () => undefined,
    success: () => 0,
    loading: () => 0,
    error: (title: string) => page.said.push(title)
  })
}))

/** What the server answers a save with. */
type Saved = {
  readonly revision: number
  readonly changed: boolean
  readonly notApplied: ReadonlyArray<StaleAccept>
  readonly decidedSince: ReadonlyArray<DecidedSince>
}

const out = decisionFromFlags({ out: true })
const kept = decisionFromFlags({ kept: true })

/** What the server refuses a confirm with. */
type Refusal = DraftMoved | AcceptsTakenBack | AlreadyImported

/**
 * A server for one import: every request answers only when the test says so, and is kept as it was sent. Every
 * runtime keeps `time` (the test's clock), so nothing here waits for real: `settle` lets the work finish.
 */
const worldOn = (options: { readonly id: ImportId; readonly time: Layer.Layer<never> }) => {
  const { id, time } = options
  const gets: Array<Deferred.Deferred<ImportView>> = []
  const saves: Array<{
    readonly delta: Omit<SaveRequest, "madeOn">
    readonly madeOn: Readonly<Record<string, number>>
    readonly answer: Deferred.Deferred<Saved, HttpApiError.InternalServerErrorProblem>
  }> = []
  const confirms: Array<{
    readonly payload: ConfirmRequest
    readonly answer: Deferred.Deferred<ImportView, Refusal>
    readonly keptAlive: boolean
  }> = []
  return registryOnTime({
    ...registryStart,
    time,
    endpoints: {
      imports: {
        get: () => {
          const answer = Deferred.makeUnsafe<ImportView>()
          gets.push(answer)
          return Deferred.await(answer)
        },
        decide: (request: { readonly payload: SaveRequest }) => {
          const answer = Deferred.makeUnsafe<Saved, HttpApiError.InternalServerErrorProblem>()
          // What it was made on is kept beside the rows, so a test of the rows reads the rows.
          const { madeOn, ...delta } = request.payload
          saves.push({ delta, madeOn, answer })
          return Deferred.await(answer)
        },
        // Whether it went as the browser keeps it when the page is left (`keepalive`) is kept beside it.
        commit: (request: { readonly payload: ConfirmRequest }) =>
          Effect.flatMap(Effect.serviceOption(FetchHttpClient.RequestInit), (init) => {
            const answer = Deferred.makeUnsafe<ImportView, Refusal>()
            const keptAlive = O.exists(init, (given) => given.keepalive === true)
            confirms.push({ payload: request.payload, answer, keptAlive })
            return Deferred.await(answer)
          })
      }
    }
  }).pipe(
    Effect.map((registry) => {
      const atRevision = (parts: Partial<ImportView> & { readonly revision: number }) => viewAt({ id, ...parts })
      registry.set(importViewOf(id), atRevision({ revision: 10, decisions: { "row-7": kept } }))
      registry.mount(importViewShownOf(id))
      registry.mount(reviewLocalOf(id))
      registry.mount(followDraftOf(id))
      const happened = (event: DraftState.Message) => registry.set(draftEventsOf(id), event)
      return {
        registry,
        atRevision,
        gets,
        saves,
        confirms,
        // What each confirm said of the draft; its press (`commandId`, `seen`, `shown`) is read by `pressed`.
        sent: () =>
          A.map(confirms, ({ payload: { revision, madeOn, set, clear } }) => ({ revision, madeOn, set, clear })),
        pressed: () => A.map(confirms, ({ payload: { commandId, seen, shown } }) => ({ commandId, seen, shown })),
        keptAlive: () => A.map(confirms, (confirm) => confirm.keptAlive),
        decide: (rowId: string) =>
          happened(DraftState.Message.cases.Decided.make({ changes: { [rowId]: O.some(out) } })),
        press: () => happened(DraftState.Message.cases.ConfirmPressed.make({})),
        confirming: () => registry.get(confirmingImportOf(id)),
        heldBack: () => registry.get(confirmHeldBackOf(id)),
        shown: () => {
          const expectedSome1 = registry.get(shownDecisionsOf(id))
          assertTrue(O.isSome(expectedSome1), "expected registry.get(shownDecisionsOf(id))")
          return expectedSome1.value
        },
        held: () => {
          const expectedSome2 = registry.get(importViewOf(id)).pipe(AsyncResult.value)
          assertTrue(O.isSome(expectedSome2), "expected registry.get(importViewOf(id)).pipe(AsyncResult.value)")
          return expectedSome2.value
        },
        draft: () => registry.get(draftOf(id))
      }
    })
  )
}

/** The server for one import, on the clock of the `it.effect` test that asks for it. */
const world = (id: ImportId): ReturnType<typeof worldOn> => Effect.flatMap(testTime, (time) => worldOn({ id, time }))

describe("a confirm", () => {
  it.effect(
    "waits for the save that is out, then names the revision that save left and carries nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(31)
      const t = yield* world(id)
      yield* settle
      t.decide("row-1")
      yield* settle
      t.press()
      yield* settle
      expect([t.sent(), t.confirming()]).toEqual([[], true])
      const requiredEntry1 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry1), "expected t.saves[0]")
      yield* Deferred.succeed(requiredEntry1.value.answer, {
        revision: 11,
        changed: true,
        notApplied: [],
        decidedSince: []
      })
      yield* settle
      // Row 1 is saved; the confirm carries no row at all, only the revision the screen now holds.
      expect(t.sent()).toEqual([{ revision: 11, madeOn: {}, set: {}, clear: [] }])
      expect(t.saves.length).toBe(1)
      // The press is new, and names what the view named: this view names none, so the import before any change.
      const press = A.head(t.pressed())
      assertTrue(O.isSome(press), "expected the confirm's press")
      expect([S.is(ConfirmId)(press.value.commandId), press.value.seen, press.value.shown]).toEqual([true, 0, ""])
      // Sent as the browser keeps it when the page is left: a person who leaves right after pressing still has it.
      expect(t.keptAlive()).toEqual([true])
    })
  )

  it.effect(
    "carrying more decisions not saved yet than the browser can keep past the page is sent as before, whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(37)
      const t = yield* world(id)
      yield* settle
      // 2,000 rows left out, and their save fails: they wait, and ride with the confirm, far over the 32 KiB kept.
      const rows = A.map(A.range(1, 2000), (n) => `row-${n}`)
      t.registry.set(
        draftEventsOf(id),
        DraftState.Message.cases.Decided.make({
          changes: R.fromEntries(A.map(rows, (row) => [row, O.some(out)] as const))
        })
      )
      yield* settle
      for (const save of t.saves) yield* Deferred.fail(save.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      t.press()
      yield* settle
      expect(A.map(t.sent(), ({ set }) => R.size(set))).toEqual([2000])
      expect(t.keptAlive()).toEqual([false])
    })
  )

  it.effect(
    "refused because the draft moved on is said on the screen, asks for the newer picture, and is not sent again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(32)
      const t = yield* world(id)
      yield* settle
      page.went.length = 0
      page.said.length = 0
      t.press()
      yield* settle
      expect(t.sent()).toEqual([{ revision: 10, madeOn: {}, set: {}, clear: [] }])
      const asked = t.gets.length
      const requiredEntry2 = A.get(t.confirms, 0)
      assertTrue(O.isSome(requiredEntry2), "expected t.confirms[0]")
      yield* Deferred.fail(
        requiredEntry2.value.answer,
        DraftMoved.make({ detail: ReviewFailure.cases.MovedConfirm.make({}), revision: 11 })
      )
      yield* settle
      // Nothing was imported and the screen says so above the review, not in a toast that goes away; the button
      // waits while the newer picture is read.
      expect([t.confirming(), t.heldBack(), page.said, page.went]).toEqual([
        true,
        O.some({ read: false, apart: 0, accepts: [], said: O.none() }),
        [],
        []
      ])
      expect([t.gets.length, t.confirms.length]).toEqual([asked + 1, 1])
      // The newer picture: somebody else left row 5 out.
      const expectedSome3 = A.last(t.gets)
      assertTrue(O.isSome(expectedSome3), "expected A.last(t.gets)")
      yield* Deferred.succeed(
        expectedSome3.value,
        t.atRevision({ revision: 11, decisions: { "row-7": kept, "row-5": out } })
      )
      yield* settle
      expect([t.shown(), t.heldBack(), t.confirming()]).toEqual([
        { "row-7": kept, "row-5": out },
        O.some({ read: true, apart: 1, accepts: [], said: O.none() }),
        false
      ])

      // The person has seen it and confirms again: on the newer revision, and the server makes it.
      t.press()
      yield* settle
      expect([O.map(A.last(t.sent()), (sent) => sent.revision), t.heldBack()]).toEqual([O.some(11), O.none()])
      const result = O.some(
        ImportResult.make({
          importedBy: "Dana Whitfield",
          importedAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
          created: 3,
          updated: 0,
          already: 0,
          notImported: 0,
          takenBack: 0,
          fixed: { rows: 0, cells: 0 },
          rows: A.map([1, 2, 3], (rowNumber) =>
            RowOutcome.cases.Created.make({ rowNumber, part: O.none(), sku: `SKU-${rowNumber}`, name: "Bolt" })
          )
        })
      )
      const requiredEntry3 = A.get(t.confirms, 1)
      assertTrue(O.isSome(requiredEntry3), "expected t.confirms[1]")
      yield* Deferred.succeed(requiredEntry3.value.answer, t.atRevision({ revision: 12, status: "Imported", result }))
      yield* settle
      expect([t.held().revision, t.held().status]).toEqual([12, "Imported"])
      // The draft ends on the confirmed picture: nothing held, nothing left over (every row was in the confirm).
      expect([t.draft().ended, t.draft().leftOver, O.isNone(t.draft().held), t.draft().unsent]).toEqual([
        true,
        O.none(),
        true,
        {}
      ])
      expect(page.went).toEqual([`/?import=${id}&step=result`])
    })
  )

  it.effect(
    "refused at the revision it named, because a stored item changed, says the server's words and waits for nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(38)
      const t = yield* world(id)
      yield* settle
      t.press()
      yield* settle
      const asked = t.gets.length
      const first = yield* Effect.fromOption(A.get(t.confirms, 0))
      const reason =
        "SHH-9574 (Oak Foam Insert, edited) changed since this review, so nothing was changed. Look at it again before you confirm."
      yield* Deferred.fail(
        first.answer,
        DraftMoved.make({
          detail: ReviewFailure.cases.ChangedItem.make({ sku: "SHH-9574", name: "Oak Foam Insert, edited" }),
          revision: 10
        })
      )
      yield* settle
      // The import is still at revision 10: no newer picture is waited for, the button is free, and the import is asked
      // again so the review shows the item as it is now.
      expect([t.confirming(), t.heldBack(), t.gets.length]).toEqual([
        false,
        O.some({ read: true, apart: 0, accepts: [], said: O.some(reason) }),
        asked + 1
      ])
      const again = yield* Effect.fromOption(A.last(t.gets))
      yield* Deferred.succeed(again, t.atRevision({ revision: 10, decisions: { "row-7": kept } }))
      yield* settle
      // The person looks again and confirms: on the same revision, and the words are gone.
      t.press()
      yield* settle
      expect([A.map(t.sent(), (sent) => sent.revision), t.heldBack()]).toEqual([[10, 10], O.none()])
    })
  )

  it.effect(
    "refused because somebody else confirmed it is said, and the import is asked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(33)
      const t = yield* world(id)
      yield* settle
      t.decide("row-1")
      yield* settle
      const requiredEntry4 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry4), "expected t.saves[0]")
      yield* Deferred.succeed(requiredEntry4.value.answer, {
        revision: 11,
        changed: true,
        notApplied: [],
        decidedSince: []
      })
      yield* settle
      page.said.length = 0
      page.went.length = 0
      t.press()
      yield* settle
      const asked = t.gets.length
      const requiredEntry5 = A.get(t.confirms, 0)
      assertTrue(O.isSome(requiredEntry5), "expected t.confirms[0]")
      yield* Deferred.fail(
        requiredEntry5.value.answer,
        AlreadyImported.make({ detail: ReviewFailure.cases.AlreadyImported.make({ fileName: "items.csv" }) })
      )
      yield* settle
      expect([t.confirming(), t.heldBack(), page.said.length, page.went]).toEqual([false, O.none(), 1, []])
      expect(t.gets.length).toBe(asked + 1)
    })
  )

  it.effect(
    "a save answered without an accept says so, and the row shows its proposal open again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(35)
      const t = yield* world(id)
      yield* settle
      page.said.length = 0
      const accepted = decisionFromFlags({ accepted: ["unitCost"] })
      t.registry.set(
        draftEventsOf(id),
        DraftState.Message.cases.Decided.make({ changes: { "row-55": O.some(accepted) } })
      )
      yield* settle
      expect(t.saves[0]?.madeOn).toEqual({ "row-55": 10 })
      const requiredEntry6 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry6), "expected t.saves[0]")
      yield* Deferred.succeed(requiredEntry6.value.answer, {
        revision: 11,
        changed: true,
        notApplied: [StaleAccept.make({ rowId: "row-55", field: "unitCost", kind: "Accept" }, { disableChecks: true })],
        decidedSince: []
      })
      yield* settle
      expect(page.said).toEqual(["An accept was taken back"])
      expect(t.shown()["row-55"]).toEqual(decisionFromFlags({}))
    })
  )

  it.effect(
    "refused for an accept made before its column was matched again: nothing was imported, the accept is named, the button is free at once, and a row that was only that accept writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(36)
      const t = yield* world(id)
      yield* settle
      page.said.length = 0
      const accepted = decisionFromFlags({ accepted: ["unitCost"] })
      t.registry.set(
        draftEventsOf(id),
        DraftState.Message.cases.Decided.make({ changes: { "row-55": O.some(accepted) } })
      )
      yield* settle
      // The save fails: the row waits, and rides with the confirm.
      const requiredEntry7 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry7), "expected t.saves[0]")
      yield* Deferred.fail(requiredEntry7.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      t.press()
      yield* settle
      expect(t.sent()).toEqual([{ revision: 10, madeOn: { "row-55": 10 }, set: { "row-55": accepted }, clear: [] }])
      const asked = t.gets.length
      const requiredEntry8 = A.get(t.confirms, 0)
      assertTrue(O.isSome(requiredEntry8), "expected t.confirms[0]")
      yield* Deferred.fail(
        requiredEntry8.value.answer,
        AcceptsTakenBack.make({
          accepts: [{ rowId: "row-55", field: "unitCost", kind: "Accept" }]
        })
      )
      yield* settle
      // Nothing was imported, said above the review with the accept named; the server checked the revision first, so
      // the screen already holds the picture the confirm named and the button is free at once. The row goes without
      // the accept, and the import is asked for.
      expect([t.heldBack(), t.confirming(), t.gets.length]).toEqual([
        O.some({
          read: true,
          apart: 0,
          accepts: [{ rowId: "row-55", field: "unitCost", kind: "Accept" }],
          said: O.none()
        }),
        false,
        asked + 1
      ])
      expect(page.said).toEqual(["Not saved yet", "An accept was taken back"])
      const expectedSome4 = A.last(t.gets)
      assertTrue(O.isSome(expectedSome4), "expected A.last(t.gets)")
      yield* Deferred.succeed(expectedSome4.value, t.atRevision({ revision: 11, decisions: { "row-7": kept } }))
      yield* settle
      expect([t.heldBack(), t.confirming()]).toEqual([
        O.some({
          read: true,
          apart: 0,
          accepts: [{ rowId: "row-55", field: "unitCost", kind: "Accept" }],
          said: O.none()
        }),
        false
      ])
      // The row's only decision was the accept: without it, it is a decision the person never made, and nothing is
      // written for it, even once the import has been read again (the server is sent no empty decision for row 55).
      expect(A.length(t.saves)).toBe(1)
    })
  )
})
