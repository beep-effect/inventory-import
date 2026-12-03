/**
 * The review's draft while its screen is open, without the screen: the machine (`Draft.state.ts`, tested on its own
 * against every ordering) wired to the import's read and to the server. What is held here is the wiring: that a save
 * sends the rows the person changed and nothing else, that its answer goes into the view held, that the server is
 * asked again when it must be and the ask is not lost, and that leaving and coming back loses nothing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import type { SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { AlreadyImported } from "@inventory/catalog-contract/Import/Import.rejection"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { draftOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import type { RowChanges } from "@inventory/catalog-web/Draft/values/State.value"
import { importTableOf, importViewOf, importViewShownOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { giveView } from "@inventory/catalog-web/Import/Imports.atoms"
import {
  draftEventsOf,
  followDraftOf,
  regionEpochOf,
  regionStateOf,
  reviewInputOf,
  reviewLocalOf,
  reviewStateOf,
  shownDecisionsOf,
  whileCurrent
} from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { ReviewLocal } from "@inventory/catalog-web/Review/values/ReviewLocal.value"
import { settle, testTime } from "@inventory/client/TestWorld"
import { act } from "@inventory/review/Draft/Act.rules"
import { restored, saved } from "@inventory/review/Draft/DraftStart.rules"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"

import type { SaveAnswer } from "../support/catalog.ts"
import { importNo, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"

/** These rule-only cases declare no drawing columns; the same domain is reused between decisions. */
const reviewColumns: ReadonlyArray<ReviewColumn> = []

// What is said to the person.
const page = vi.hoisted(() => ({ said: Array<string>() }))
vi.mock("sonner", () => ({
  toast: Object.assign((title: string) => page.said.push(title), {
    dismiss: () => undefined,
    success: () => 0,
    loading: () => 0,
    error: (title: string) => page.said.push(title)
  })
}))

/** What the server answers a save with. */
type Saved = SaveAnswer

const out = decisionFromFlags({ out: true })
const kept = decisionFromFlags({ kept: true })

/** The server's refusal of a save (the import is no longer open), or its own failure, which is sent again. */
type Refusal = AlreadyImported | HttpApiError.InternalServerErrorProblem

/**
 * A server for one import: `get` and `decide` answer only when the test says so, and keep what they were sent. Every
 * runtime keeps the test's clock (`time`), so a save's second try waits for `TestClock.adjust`, never for real.
 */
const worldOn = (options: { readonly id: ImportId; readonly time: Layer.Layer<never> }) => {
  const { id, time } = options
  const gets: Array<Deferred.Deferred<ImportView>> = []
  const saves: Array<{
    readonly delta: DecisionDelta
    readonly madeOn: Readonly<Record<string, number>>
    readonly answer: Deferred.Deferred<Saved, Refusal>
  }> = []
  return registryOnTime({
    ...registryStart,
    retryWrites: true,
    time,
    endpoints: {
      imports: {
        get: () => {
          const answer = Deferred.makeUnsafe<ImportView>()
          gets.push(answer)
          return Deferred.await(answer)
        },
        // Each time the request is sent (a retry too) is a save of its own, answered on its own.
        decide: (request: { readonly payload: SaveRequest }) =>
          Effect.suspend(() => {
            const answer = Deferred.makeUnsafe<Saved, Refusal>()
            // What it was made on is kept beside the rows, so a test of the rows reads the rows.
            const { madeOn, over: _over, ...delta } = request.payload
            saves.push({ delta: DecisionDelta.make(delta, { disableChecks: true }), madeOn, answer })
            return Deferred.await(answer)
          })
      }
    }
  }).pipe(
    Effect.map((registry) => {
      const atRevision = (parts: Partial<ImportView> & { readonly revision: number }) => viewAt({ id, ...parts })
      return {
        registry,
        atRevision,
        saves,
        deltas: () => A.map(saves, (save) => save.delta),
        /** The Review step is drawn: the import's read and the follower are mounted, as the step mounts them. */
        open: () => {
          const stopShown = registry.mount(importViewShownOf(id))
          const stopLocal = registry.mount(reviewLocalOf(id))
          const stopFollow = registry.mount(followDraftOf(id))
          // Leaving lets the screen's own state go; the import's read stays, as the import page keeps it.
          return () => {
            stopFollow()
            stopLocal()
            stopShown()
            registry.mount(importViewOf(id))
          }
        },
        give: (view: ImportView) => registry.set(importViewOf(id), view),
        answerGet: (n: number, view: ImportView) => {
          const requiredEntry1 = A.get(gets, n)
          assertTrue(O.isSome(requiredEntry1), "expected gets[n]")
          return Deferred.succeed(requiredEntry1.value, view)
        },
        /** The server answers a save: at this revision, and (unless the test says otherwise) as the save that moved it. */
        answerSave: (n: number, revision: number, changed: boolean) => {
          const requiredEntry2 = A.get(saves, n)
          assertTrue(O.isSome(requiredEntry2), "expected saves[n]")
          return Deferred.succeed(requiredEntry2.value.answer, { revision, changed, notApplied: [], decidedSince: [] })
        },
        refuseSave: (n: number) => {
          const requiredEntry3 = A.get(saves, n)
          assertTrue(O.isSome(requiredEntry3), "expected saves[n]")
          return Deferred.fail(
            requiredEntry3.value.answer,
            AlreadyImported.make({ detail: ReviewFailure.cases.AlreadyImported.make({ fileName: "items.csv" }) })
          )
        },
        /** The server fails the save itself: the client sends it again, later. */
        failSave: (n: number) => {
          const requiredEntry4 = A.get(saves, n)
          assertTrue(O.isSome(requiredEntry4), "expected saves[n]")
          return Deferred.fail(requiredEntry4.value.answer, HttpApiError.InternalServerErrorProblem.make({}))
        },
        gets: () => gets.length,
        held: () => {
          const expectedSome1 = registry.get(importViewOf(id)).pipe(AsyncResult.value)
          assertTrue(O.isSome(expectedSome1), "expected registry.get(importViewOf(id)).pipe(AsyncResult.value)")
          return expectedSome1.value
        },
        draft: () => registry.get(draftOf(id)),
        shown: () => {
          const expectedSome2 = registry.get(shownDecisionsOf(id))
          assertTrue(O.isSome(expectedSome2), "expected registry.get(shownDecisionsOf(id))")
          return expectedSome2.value
        },
        epoch: () => registry.get(regionEpochOf(id))
      }
    })
  )
}

/** The server for one import, on the clock of the `it.effect` test that asks for it. */
const world = (id: ImportId): ReturnType<typeof worldOn> => Effect.flatMap(testTime, (time) => worldOn({ id, time }))

/** A save's first backoff (400 ms, `callWrite`), and a fifth more for its jitter: the second try has left by then. */
const secondTry = "480 millis"

/** The person changes rows on the screen. */
const decide: {
  (id: ImportId, changes: RowChanges): (registry: AtomRegistry.AtomRegistry) => void
  (registry: AtomRegistry.AtomRegistry, id: ImportId, changes: RowChanges): void
} = dual(3, (registry: AtomRegistry.AtomRegistry, id: ImportId, changes: RowChanges): void =>
  registry.set(draftEventsOf(id), DraftState.Message.cases.Decided.make({ changes }))
)

describe("a saved decision", () => {
  it.effect(
    "sends the rows the person changed and nothing else, and changes only the decisions and the revision of the view held",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(1)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10, decisions: { "row-7": kept } }))
      t.open()
      yield* settle
      decide(t.registry, id, { "row-1": O.some(out) })
      yield* settle
      expect(t.deltas()).toEqual([{ set: { "row-1": out }, clear: [] }])
      // Suggestions arrive while the save is out.
      const suggestions = [
        Suggestion.cases.Name.make({
          id: SuggestionId.make("00000000-0000-4000-8000-000000000003"),
          rowId: RowId.make("row-3"),
          rowNumber: 3,
          from: "",
          to: "Bolt",
          by: suggestedByRule,
          confidence: "Low",
          basis: ProposalEvidence.cases.Legacy.make({ text: "Description names a bolt" })
        })
      ]
      t.give(t.atRevision({ revision: 10, decisions: { "row-7": kept }, suggestions }))
      yield* t.answerSave(0, 11, true)
      yield* settle
      const held = t.held()
      expect([held.revision, held.decisions, held.suggestions]).toEqual([
        11,
        { "row-7": kept, "row-1": out },
        suggestions
      ])
      // The next revision of this screen's own save: nothing to ask the server for.
      expect(t.gets()).toBe(0)
      expect(DraftState.settled(t.draft())).toBe(true)
    })
  )

  it.effect(
    "that finds someone else saved in between asks again, keeps the person's row on screen, and never sends theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(2)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10 }))
      t.open()
      yield* settle
      decide(t.registry, id, { "row-1": O.some(out) })
      yield* settle
      // Two revisions on: somebody else saved between.
      yield* t.answerSave(0, 12, true)
      yield* settle
      expect(t.gets()).toBe(1)
      expect(t.shown()).toEqual({ "row-1": out })
      const theirs: SavedDecisions = { "row-1": out, "row-5": kept }
      yield* t.answerGet(0, t.atRevision({ revision: 12, decisions: theirs }))
      yield* settle
      expect([t.epoch(), t.shown(), O.map(t.draft().held, (held) => held.revision)]).toEqual([1, theirs, O.some(12)])
      // The next decision carries its own row only.
      decide(t.registry, id, { "row-9": O.some(out) })
      yield* settle
      expect(t.deltas()[1]).toEqual({ set: { "row-9": out }, clear: [] })
    })
  )

  it.effect(
    "that typed a SKU asks which items are already there, and the next save's answer does not end that ask",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(3)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10 }))
      t.open()
      yield* settle
      const typed = decisionFromFlags({ edits: { sku: "AB-1" } })
      decide(t.registry, id, { "row-1": O.some(typed) })
      yield* settle
      yield* t.answerSave(0, 11, true)
      yield* settle
      // Asked, and still out.
      expect(t.gets()).toBe(1)
      decide(t.registry, id, { "row-2": O.some(out) })
      yield* settle
      yield* t.answerSave(1, 12, true)
      yield* settle
      // The second save's answer is put into the view while the ask is out, and does not end it: one ask, still out.
      expect([t.gets(), t.held().revision]).toEqual([1, 12])
      const stored = [
        ItemFields.make({
          sku: "ABC-1001",
          name: "Bolt",
          description: O.none(),
          category: "Components",
          uom: "EA",
          unitCost: BigDecimal.make(1n, 0),
          quantityOnHand: 1,
          reorderPoint: O.none(),
          stocking: active,
          lotTracked: false,
          tags: [],
          firstReceivedOn: O.none(),
          dimensions: O.none(),
          vendors: []
        })
      ]
      // The ask lands with what the server held when it left. The view keeps the later picture the save put in place,
      // and the server is asked once more, for what that save changed.
      yield* t.answerGet(0, t.atRevision({ revision: 11, decisions: { "row-1": typed }, storedItems: stored }))
      yield* settle
      expect([t.gets(), t.held().revision]).toEqual([2, 12])
      yield* t.answerGet(
        1,
        t.atRevision({ revision: 12, decisions: { "row-1": typed, "row-2": out }, storedItems: stored })
      )
      yield* settle
      expect(t.held().storedItems).toEqual(stored)
      expect(t.shown()).toEqual({ "row-1": typed, "row-2": out })
    })
  )

  it.effect(
    "that finds someone else saved, while a read that left after the save is out, asks once more: that read may have been served before the save was written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(11)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10 }))
      t.open()
      yield* settle
      decide(t.registry, id, { "row-1": O.some(out) })
      yield* settle
      // The import is read again after the save left (the person came back to the tab), and is still out.
      yield* TestClock.adjust("1 millis")
      t.registry.refresh(importViewOf(id))
      yield* settle
      expect(t.gets()).toBe(1)
      // Two revisions on: somebody else saved between. The read left before this answer, so it may not have it.
      yield* TestClock.adjust("1 millis")
      yield* t.answerSave(0, 12, true)
      yield* settle
      expect(t.gets()).toBe(1)
      // It was: the server read the import before it wrote the save. It is asked once more, and that one has both.
      yield* t.answerGet(0, t.atRevision({ revision: 10 }))
      yield* settle
      expect(t.gets()).toBe(2)
      const theirs: SavedDecisions = { "row-1": out, "row-5": kept }
      yield* t.answerGet(1, t.atRevision({ revision: 12, decisions: theirs }))
      yield* settle
      expect([t.gets(), t.shown(), O.map(t.draft().held, (held) => held.revision)]).toEqual([2, theirs, O.some(12)])
    })
  )

  it.effect(
    "does not ask twice when Confirm finds a read that started after the save answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(14)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10 }))
      t.open()
      yield* settle
      decide(t.registry, id, { "row-1": O.some(out) })
      yield* settle
      // Another person saved in between, so this tab asks for the new picture.
      yield* TestClock.adjust("1 millis")
      yield* t.answerSave(0, 12, true)
      yield* settle
      expect(t.gets()).toBe(1)

      // Coming back to the tab starts a fresh read after the save's answer.
      yield* TestClock.adjust("1 millis")
      t.registry.refresh(importViewOf(id))
      yield* settle
      expect(t.gets()).toBe(2)
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.ConfirmPressed.make({}))
      yield* settle
      expect(t.draft().heldBack).toMatchObject(O.some({ read: false }))
      const theirs: SavedDecisions = { "row-1": out, "row-5": kept }
      yield* t.answerGet(1, t.atRevision({ revision: 12, decisions: theirs }))
      yield* settle
      expect([t.gets(), t.shown(), t.held().revision]).toEqual([2, theirs, 12])
    })
  )

  it.effect(
    "sent again after the server failed it, and answered while a read that left after the first try is out, asks once more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(13)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10 }))
      t.open()
      yield* settle
      decide(t.registry, id, { "row-1": O.some(out) })
      yield* settle
      // The first try fails on the server; the client sends it again after a pause.
      yield* t.failSave(0)
      // Meanwhile the import is read again, and the server answers that read before it writes the second try.
      t.registry.refresh(importViewOf(id))
      yield* settle
      expect([t.gets(), t.saves.length]).toEqual([1, 1])
      yield* TestClock.adjust(secondTry)
      yield* settle
      expect(t.saves.length).toBe(2)
      // The second try answers: somebody else saved between. The read out left before this answer.
      yield* t.answerSave(1, 12, true)
      yield* settle
      yield* t.answerGet(0, t.atRevision({ revision: 10 }))
      yield* settle
      // Asked once more, and that one has the person's row and the other person's.
      expect(t.gets()).toBe(2)
      const theirs: SavedDecisions = { "row-1": out, "row-5": kept }
      yield* t.answerGet(1, t.atRevision({ revision: 12, decisions: theirs }))
      yield* settle
      expect([t.shown(), O.map(t.draft().held, (held) => held.revision)]).toEqual([theirs, O.some(12)])
    })
  )

  it.effect(
    "that finds someone else saved, while a read that left before the save is out, asks once more after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(12)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10 }))
      t.open()
      yield* settle
      t.registry.refresh(importViewOf(id))
      yield* settle
      expect(t.gets()).toBe(1)
      // The save leaves while that read is out, and its answer says somebody else saved between.
      decide(t.registry, id, { "row-1": O.some(out) })
      yield* settle
      yield* t.answerSave(0, 12, true)
      yield* settle
      // The read is not ended: it lands with what the server held before the save, and only then is asked once more.
      expect(t.gets()).toBe(1)
      yield* t.answerGet(0, t.atRevision({ revision: 10 }))
      yield* settle
      expect(t.gets()).toBe(2)
      expect(t.shown()).toEqual({ "row-1": out })
      const theirs: SavedDecisions = { "row-1": out, "row-5": kept }
      yield* t.answerGet(1, t.atRevision({ revision: 12, decisions: theirs }))
      yield* settle
      expect([t.gets(), t.shown(), O.map(t.draft().held, (held) => held.revision)]).toEqual([2, theirs, O.some(12)])
    })
  )

  it.effect(
    "is not followed by a request when no SKU was typed, however many rows were decided",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(4)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10 }))
      t.open()
      yield* settle
      decide(t.registry, id, { "row-1": O.some(out), "row-2": O.some(out), "row-3": O.some(out) })
      yield* settle
      yield* t.answerSave(0, 11, true)
      yield* settle
      expect(t.gets()).toBe(0)
    })
  )

  it.effect(
    "the server refuses puts the screen back, asks again, and is not shown or sent again on the next visit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(5)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10, decisions: { "row-7": kept } }))
      const leave = t.open()
      yield* settle
      decide(t.registry, id, { "row-1": O.some(out) })
      yield* settle
      page.said.length = 0
      yield* t.refuseSave(0)
      yield* settle
      expect([t.shown(), t.gets(), t.epoch()]).toEqual([{ "row-7": kept }, 1, 1])
      // The refusal is said as such, once; the region starting again is not said as another screen's change.
      expect(page.said).toEqual(["Your last decision was not saved"])
      leave()
      yield* settle
      t.open()
      yield* settle
      expect(t.shown()).toEqual({ "row-7": kept })
      decide(t.registry, id, { "row-2": O.some(out) })
      yield* settle
      expect(t.deltas()[1]).toEqual({ set: { "row-2": out }, clear: [] })
    })
  )
})

describe("leaving the Review step and coming back", () => {
  it.effect(
    "while a save is out keeps the person's decision on screen; its answer is the person's own and starts nothing again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(6)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10 }))
      const leave = t.open()
      yield* settle
      decide(t.registry, id, { "row-12": O.some(out) })
      yield* settle
      leave()
      yield* settle
      const before = t.epoch()
      yield* t.answerSave(0, 11, true)
      yield* settle
      expect([t.held().revision, t.held().decisions]).toEqual([11, { "row-12": out }])
      // The answer moved the view by the person's own row, and let the draft go (nobody looks): one new epoch, for
      // the let-go alone. Back on the step the region is drawn once, from the view as the save left it.
      expect(t.epoch()).toBe(before + 1)
      t.open()
      yield* settle
      expect([t.shown(), t.epoch()]).toEqual([{ "row-12": out }, before + 1])
    })
  )

  it.effect(
    "keeps nothing of the draft once the server has everything",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(7)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10 }))
      const leave = t.open()
      yield* settle
      decide(t.registry, id, { "row-1": O.some(out) })
      yield* settle
      yield* t.answerSave(0, 11, true)
      yield* settle
      leave()
      yield* settle
      assertNone(t.draft().held)
      expect(R.isEmptyReadonlyRecord(t.draft().unsent)).toBe(true)
    })
  )
})

describe("a view put in place from a card's Continue", () => {
  it.effect(
    "never replaces a later revision the tab holds, and asks the server for nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(8)
      const t = yield* world(id)
      t.registry.mount(giveView)
      // Nothing held: the card's view is the one, with no request.
      t.registry.set(giveView, t.atRevision({ revision: 10 }))
      yield* settle
      expect(t.gets()).toBe(0)
      t.registry.mount(importViewOf(id))
      yield* settle
      expect(t.held().revision).toBe(10)
      // The import's own screens were told of revision 12 since.
      t.give(t.atRevision({ revision: 12, decisions: { "row-1": out } }))
      yield* settle
      t.registry.set(giveView, t.atRevision({ revision: 10 }))
      yield* settle
      expect([t.held().revision, t.held().decisions]).toEqual([12, { "row-1": out }])
    })
  )
})

describe("the review's local history", () => {
  it.effect(
    "keeps its encoded state and suggestions when the region has an empty undo history",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const codec = ReviewLocal.pipe(S.toCodecJson, S.fromJsonString)
      const encoded = yield* S.encodeEffect(codec)(ReviewLocal.make({ state: O.some(restored({})) }))
      expect(encoded).toBe(
        '{"state":{"_tag":"Some","value":{"decisions":[],"undo":[],"redo":[]}},"suggested":{"_tag":"None"}}'
      )
    })
  )
})

describe("the review's input", () => {
  it.effect(
    "stays the same object when the import is read again and only its draft moved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(9)
      const t = yield* world(id)
      const table = StagedTable.make({
        fileName: "items.csv",
        kind: "Csv",
        sheet: O.none(),
        headerRowNumber: 1,
        columns: [{ index: 0, letter: "A", label: "SKU" }],
        rows: [],
        notes: []
      })
      t.registry.set(importTableOf(id), table)
      t.registry.mount(importTableOf(id))
      t.give(t.atRevision({ revision: 10 }))
      t.open()
      t.registry.mount(reviewInputOf(id))
      yield* settle
      const first = t.registry.get(reviewInputOf(id))
      assertTrue(O.isSome(first))
      // The same import decoded anew, one revision on: every part a new object with the same values.
      t.give(t.atRevision({ revision: 11, decisions: { "row-1": out }, suggestions: [], choices: [] }))
      yield* settle
      expect(t.registry.get(reviewInputOf(id))).toBe(first)
    })
  )
})

describe("the decisions the review is worked out from", () => {
  it.effect(
    "stay the same object while the view answers the same and the screen's own state changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(10)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10, decisions: { "row-1": out } }))
      t.open()
      t.registry.mount(shownDecisionsOf(id))
      yield* settle
      const first = t.registry.get(shownDecisionsOf(id))
      // The view is read again and answers the same; a match starts and ends.
      t.give(t.atRevision({ revision: 10, decisions: { "row-1": out } }))
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.MatchStarted.make({}))
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.MatchEnded.make({}))
      yield* settle
      expect(t.registry.get(shownDecisionsOf(id))).toBe(first)
    })
  )
})

describe("the region's decisions for one import", () => {
  it.effect(
    "start once: nothing but a decision or a new draft works them out again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(40)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10, decisions: { "row-1": out } }))
      t.open()
      let started = 0
      t.registry.subscribe(reviewStateOf(id), () => (started += 1))
      yield* settle
      const first = t.registry.get(reviewStateOf(id))
      expect(R.keys(saved(first))).toEqual(["row-1"])

      // What the screen changes while it is drawn again and again: none of it is the decisions.
      t.registry.update(reviewLocalOf(id), (now) => ({ ...now, suggested: O.none() }))
      t.registry.set(draftEventsOf(id), DraftState.Message.cases.MatchStarted.make({}))
      yield* settle
      expect(t.registry.get(reviewStateOf(id))).toBe(first)
      expect(started).toBe(0)
    })
  )

  it.effect(
    "written by the region are shown, and the server is sent the rows the action changed, once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(41)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10, decisions: { "row-7": kept } }))
      t.open()
      t.registry.mount(reviewStateOf(id))
      yield* settle
      const before = t.registry.get(reviewStateOf(id))
      const rows = [ReviewRow.make({ id: "row-2", line: 2, cells: {} })]
      const left = act({
        columns: reviewColumns,
        rows,
        state: before,
        action: { type: "LeaveOut" as const, rowIds: ["row-2"] },
        recheck: O.none(),
        fixable: () => false,
        rejects: false
      }).state

      t.registry.set(reviewStateOf(id), left)
      yield* settle
      expect(t.registry.get(reviewStateOf(id))).toBe(left)
      expect(t.shown()).toEqual({ "row-7": kept, "row-2": out })
      expect(t.deltas()).toEqual([{ set: { "row-2": out }, clear: [] }])

      // The undo takes back exactly the row of the step it undoes, while the first save is still out.
      const undone = act({
        columns: reviewColumns,
        rows,
        state: left,
        action: { type: "Undo" as const },
        recheck: O.none(),
        fixable: () => false,
        rejects: false
      })
      t.registry.set(reviewStateOf(id), undone.state)
      yield* t.answerSave(0, 11, true)
      yield* settle
      expect(t.deltas()[1]).toEqual({ set: {}, clear: ["row-2"] })
      expect(t.shown()).toEqual({ "row-7": kept })
    })
  )

  it.effect(
    "of a region about to be drawn again from a newer draft are not handed to it first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(42)
      const t = yield* world(id)
      t.give(t.atRevision({ revision: 10, decisions: { "row-1": out } }))
      t.open()
      yield* settle
      const epoch = t.epoch()
      // What the region drawn at this epoch is given: its decisions, and something worked out from the draft (as
      // its rows are), each counted when it is worked out again.
      const mine = regionStateOf(id)(epoch)
      const rows = whileCurrent({ id, epoch, source: shownDecisionsOf(id) })
      let worked = 0
      t.registry.subscribe(mine, () => (worked += 1))
      t.registry.subscribe(rows, () => (worked += 1))
      const before = [t.registry.get(mine), t.registry.get(rows)]

      // Somebody else left another row out: the draft is newer, and the region is to be drawn again from it.
      t.give(t.atRevision({ revision: 12, decisions: { "row-1": out, "row-5": out } }))
      yield* settle
      expect(t.epoch()).toBe(epoch + 1)
      // The region on its way out holds what it had: every row of it is not worked out again only to leave.
      expect([t.registry.get(mine), t.registry.get(rows)]).toEqual(before)
      expect(t.registry.get(mine)).toBe(before[0])
      expect(worked).toBe(0)
      // The region drawn at the new epoch starts from the newer draft.
      expect(R.keys(saved(t.registry.get(regionStateOf(id)(epoch + 1))))).toEqual(["row-1", "row-5"])

      // And a write the replaced region still makes reaches nobody.
      const rowsOf = [ReviewRow.make({ id: "row-2", line: 2, cells: {} })]
      const late = act({
        columns: reviewColumns,
        rows: rowsOf,
        state: t.registry.get(mine),
        action: { type: "LeaveOut" as const, rowIds: ["row-2"] },
        recheck: O.none(),
        fixable: () => false,
        rejects: false
      }).state
      t.registry.set(mine, late)
      yield* settle
      expect(t.deltas()).toEqual([])
      expect(t.shown()).toEqual({ "row-1": out, "row-5": out })
    })
  )
})
