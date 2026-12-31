/**
 * The Review step's confirm, wired to the import's read and to the server, without the screen: the one request a press
 * sends (the change the screen holds and nothing else), the press it names (the one the model's read of the review
 * holds, never the import's view's), what holds the button back when the server does not make it, what a made confirm
 * does, and that nothing is confirmed while a decision of this tab is still to be saved.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import type * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import type { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { AlreadyImported, DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { tabQueueOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import { reviewQueueKey } from "@inventory/catalog-web/Draft/ReviewActStorage.rules"
import { QueuedActRefused } from "@inventory/catalog-web/Draft/SendQueuedReviewAct.rules"
import { HeldBack } from "@inventory/catalog-web/Draft/values/HeldBack.value"
import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import {
  ActHeld,
  ActNotSaved,
  ActSaved,
  ActSent,
  ActWaiting,
  ReviewActEntry
} from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { importTableOf, importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { pressKey } from "@inventory/catalog-web/Import/PressBefore.rules"
import { KeptPress } from "@inventory/catalog-web/Import/values/KeptPress.value"
import { deviceChoices, deviceWaitingOf } from "@inventory/catalog-web/Review/DeviceChoices.atoms"
import { liveReviewPressOf, liveReviewWaitingOf } from "@inventory/catalog-web/Review/LiveReview.atoms"
import { commitReview, importBlocked } from "@inventory/catalog-web/Review/ReviewBody.runtime"
import {
  confirmHeldBackOf,
  confirmOnScreenOf,
  confirmOutOf,
  confirmingOf,
  pressConfirmOf
} from "@inventory/catalog-web/Review/ReviewConfirm.atoms"
import { reviewInputOf } from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { currentLiveReviewOf } from "@inventory/catalog-web/Review/ReviewStep.atoms"
import { settle, testTime } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId, RequestId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"

import { importNo, itemsModelStart, itemsModelWith, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"
import { modelWorld } from "../support/modelWorld.ts"
import { memberOf, memberStart } from "../support/session.ts"
import { installTabStorage } from "../support/tabStorage.ts"

// The page: where the person is taken, and what is said to them.
const page = vi.hoisted(() => {
  const state = { went: Array<string>(), said: Array<string>(), refused: Array<ReadonlyArray<unknown>>() }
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
const toastModule = vi.hoisted(() => ({
  toast: Object.assign(
    (title: string) => {
      page.said.push(title)
      return "1"
    },
    {
      dismiss: () => undefined,
      success: () => "1",
      loading: () => "1",
      error: (title: string, ...rest: ReadonlyArray<unknown>) => {
        page.said.push(title)
        page.refused.push([title, ...rest])
        return "1"
      }
    }
  ),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))

/** What the server refuses a confirm with. */
type Refusal = DraftMoved | AlreadyImported | StorageUnavailable

const dana = memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type ReviewCall = MemberClient["ImportReview"]

/** Dana as the catalog's model holds her: who stages the import and reads its review. */
const owner = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Prairie"
})

/** The file the model's import is staged from. */
const table = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: [{ index: 0, letter: "A", label: "SKU" }],
  rows: [{ rowNumber: 2, cells: [StagedCell.make({ text: "BOLT", shown: O.none() })] }],
  notes: []
})

/** What a test holds of its world: the registry, the requests the server was sent, and the person's moves. */
interface World {
  readonly registry: AtomRegistry.AtomRegistry
  readonly atChange: (parts: Partial<ImportView>) => ImportView
  readonly gets: ReadonlyArray<Deferred.Deferred<ImportView>>
  readonly confirms: ReadonlyArray<{
    readonly payload: ConfirmRequest
    readonly answer: Deferred.Deferred<ImportView, Refusal>
    readonly keptAlive: boolean
  }>
  /** Who is signed in is asked again. */
  readonly asking: () => void
  /** And answered: nobody. */
  readonly signedOut: () => void
  /** And answered: Dana, still. */
  readonly stillSignedIn: () => void
  /** The keys of each confirm sent, in the order of its fields. */
  readonly sent: () => ReadonlyArray<ReadonlyArray<string>>
  readonly press: () => void
  readonly confirming: () => boolean
  readonly writing: () => boolean
  readonly leave: () => void
  readonly comeBack: () => () => void
  readonly heldBack: () => O.Option<HeldBack>
}

/**
 * A server for one import, with Dana signed in, on the clock of the `it.effect` test that asks for it: every request
 * answers only when the test says so, and is kept as it was sent. The Review step is drawn (`confirmOnScreenOf`
 * mounted) on the import at change 0. The model's reads are asked of `model`; with none, the page asks the model
 * nothing and holds no read of the review. With `idleTTL`, the page keeps an atom nobody reads for that long.
 */
const worldOver = Effect.fnUntraced(function* (input: {
  readonly id: ImportId
  readonly model: O.Option<MemberClient>
  readonly idleTTL: O.Option<number>
}): Effect.fn.Return<World, never, Scope.Scope> {
  const { id } = input
  const time = yield* testTime
  const signedIn = Atom.make<O.Option<Member>>(dana).pipe(Atom.keepAlive)
  // True while who is signed in is being asked again: a press waits for the answer.
  const asked = Atom.make(false).pipe(Atom.keepAlive)
  const gets: Array<Deferred.Deferred<ImportView>> = []
  const confirms: Array<{
    readonly payload: ConfirmRequest
    readonly answer: Deferred.Deferred<ImportView, Refusal>
    readonly keptAlive: boolean
  }> = []
  // A made confirm follows the import's status until its items are written: here it says nothing.
  const quiet = yield* itemsModelWith(itemsModelStart)
  const registry = yield* registryOnTime({
    ...registryStart,
    idleTTL: input.idleTTL,
    time,
    signedIn: O.some(signedIn),
    asked: O.some(asked),
    model: input.model,
    watchedOn: O.some(quiet),
    endpoints: {
      imports: {
        table: () => Effect.succeed(table),
        get: () => {
          const answer = Deferred.makeUnsafe<ImportView>()
          gets.push(answer)
          return Deferred.await(answer)
        },
        commit: (request: { readonly payload: ConfirmRequest }) =>
          FetchHttpClient.RequestInit.pipe(
            Effect.serviceOption,
            Effect.flatMap((init) => {
              const answer = Deferred.makeUnsafe<ImportView, Refusal>()
              const keptAlive = O.exists(init, (given) => given.keepalive === true)
              confirms.push({ payload: request.payload, answer, keptAlive })
              return Deferred.await(answer)
            })
          )
      }
    }
  })
  const atChange = (parts: Partial<ImportView>) => viewAt({ id, ...parts })
  registry.set(importViewOf(id), atChange({ change: 0 }))
  const leave = registry.mount(confirmOnScreenOf(id))
  registry.mount(confirmHeldBackOf(id))
  page.went.length = 0
  page.said.length = 0
  page.refused.length = 0
  return {
    registry,
    atChange,
    gets,
    confirms,
    asking: () => registry.set(asked, true),
    signedOut: () => {
      registry.set(signedIn, O.none())
      registry.set(asked, false)
    },
    stillSignedIn: () => registry.set(asked, false),
    sent: () => A.map(confirms, ({ payload }) => R.keys(payload)),
    press: () => registry.set(pressConfirmOf(id), undefined),
    confirming: () => registry.get(confirmingOf(id)),
    /** Whether the button reads "Importing": only while a confirm is out. */
    writing: () => registry.get(confirmOutOf(id)),
    heldBack: () => registry.get(confirmHeldBackOf(id)),
    /** The Review step is left, and opened again. */
    leave,
    comeBack: () => registry.mount(confirmOnScreenOf(id))
  }
})

/** A page with no model: no read of the review is held. */
const world = (id: ImportId) => worldOver({ id, model: O.none(), idleTTL: O.none() })

describe("the review's confirm", () => {
  it.effect(
    "names the press and carries nothing else, kept past the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(61))
      t.press()
      yield* settle
      expect([t.sent(), t.confirming(), t.writing()]).toEqual([[["commandId", "seen", "shown"]], true, true])
      const first = yield* Effect.fromOption(A.head(t.confirms))
      expect([ConfirmId.is(first.payload.commandId), first.payload.seen, first.payload.shown]).toEqual([true, 0, ""])
      expect(first.keptAlive).toBe(true)
      // Pressed again while it is out: nothing more goes.
      t.press()
      yield* settle
      expect(t.confirms.length).toBe(1)
    })
  )

  it.effect.each([
    { came: "lost", kept: true, ends: Exit.fail(StorageUnavailable.make({ during: "Write" })) },
    {
      came: "a refusal",
      kept: false,
      ends: Exit.fail(DraftMoved.make({ detail: ReviewFailure.cases.MovedConfirm.make({}), change: 0 }))
    },
    {
      came: "imported",
      kept: false,
      ends: Exit.succeed(viewAt({ id: importNo(62), change: 1, status: "Imported", result: O.none() }))
    }
  ])(
    "keeps the press for a page loaded again until its answer: $came",
    Effect.fnUntraced(function* ({ kept, ends }): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const { storage } = yield* installTabStorage()
      const id = importNo(62)
      const t = yield* world(id)
      const key = pressKey({ actor: MemberRef.of(owner), id })
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      const { commandId } = first.payload
      const keeps = () =>
        O.fromNullOr(storage.getItem(key)).pipe(
          O.flatMap(KeptPress.FromJson.decodeOption),
          O.map((press) => press.commandId)
        )
      expect(keeps()).toEqual(O.some(commandId))
      yield* Deferred.done(first.answer, ends)
      yield* settle
      expect(keeps()).toEqual(kept ? O.some(commandId) : O.none())
    })
  )

  it.effect(
    "names the press of the model's read of the review, never the one the import's view holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(68)
      const model = yield* modelWorld({ importId: id, table, owner, members: [owner] })
      const member = yield* model.memberAs(owner)
      // The model's own read, with a press a test can tell from every other laid on it.
      const named = PressPicture.make({ seen: 7, shown: "the review's digest" })
      const review: ReviewCall = (...args: Parameters<ReviewCall>) =>
        Effect.map(member.ImportReview(...args), (read) => Struct.assign(read, { press: named }))
      const t = yield* worldOver({ id, model: O.some({ ...member, ImportReview: review }), idleTTL: O.none() })
      // The view the screen holds names another press: the confirm does not send it.
      const viewed = PressPicture.make({ seen: 3, shown: "the view's digest" })
      t.registry.set(importViewOf(id), t.atChange({ change: 0, press: O.some(viewed) }))
      t.registry.mount(importReviewOf(id))
      yield* AtomRegistry.getResult(t.registry, importReviewOf(id), { suspendOnWaiting: true }).pipe(Effect.orDie)
      yield* settle
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      expect([first.payload.seen, first.payload.shown]).toEqual([7, "the review's digest"])
    })
  )

  it.effect(
    "names what the review showed at the press, though it changes while who is signed in is asked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(78)
      const model = yield* modelWorld({ importId: id, table, owner, members: [owner] })
      const member = yield* model.memberAs(owner)
      const named = yield* Ref.make(PressPicture.make({ seen: 7, shown: "the digest at the press" }))
      const review: ReviewCall = (...args: Parameters<ReviewCall>) =>
        Effect.zipWith(member.ImportReview(...args), Ref.get(named), (read, press) => Struct.assign(read, { press }))
      const t = yield* worldOver({ id, model: O.some({ ...member, ImportReview: review }), idleTTL: O.none() })
      t.registry.mount(importReviewOf(id))
      const readNow = AtomRegistry.getResult(t.registry, importReviewOf(id), { suspendOnWaiting: true }).pipe(
        Effect.orDie
      )
      const shown = yield* readNow
      expect(shown.press.seen).toBe(7)
      t.asking()
      t.press()
      yield* settle
      expect(t.confirms).toEqual([])
      // The review on screen is another one before the answer comes.
      yield* Ref.set(named, PressPicture.make({ seen: 8, shown: "the digest after it" }))
      t.registry.refresh(importReviewOf(id))
      const newer = yield* readNow
      expect(newer.press.seen).toBe(8)
      t.stillSignedIn()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      expect([first.payload.seen, first.payload.shown]).toEqual([7, "the digest at the press"])
    })
  )

  it.effect(
    "with no read of the review held, names no press, whatever the import's view holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(69)
      const t = yield* world(id)
      const viewed = PressPicture.make({ seen: 3, shown: "the view's digest" })
      t.registry.set(importViewOf(id), t.atChange({ change: 0, press: O.some(viewed) }))
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      expect([first.payload.seen, first.payload.shown]).toEqual([0, ""])
    })
  )

  it.effect(
    "made, puts the result in place and takes the person to it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(62)
      const t = yield* world(id)
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.succeed(first.answer, t.atChange({ change: 1 }))
      yield* settle
      const held = yield* Effect.fromOption(importViewOf(id).peek(t.registry))
      expect([held.change, t.confirming(), page.went]).toEqual([1, false, [`/?import=${id}&step=result`]])
    })
  )

  it.effect(
    "keeps the review the person pressed on while it is out, though its items are read as already there meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(79)
      const model = yield* modelWorld({ importId: id, table, owner, members: [owner] })
      const member = yield* model.memberAs(owner)
      const written = yield* Ref.make<ReadonlyArray<string>>([])
      const review: ReviewCall = (...args: Parameters<ReviewCall>) =>
        Effect.zipWith(member.ImportReview(...args), Ref.get(written), (read, createdIds) =>
          Struct.assign(read, { createdIds })
        )
      const t = yield* worldOver({ id, model: O.some({ ...member, ImportReview: review }), idleTTL: O.none() })
      t.registry.mount(reviewInputOf(id))
      const readNow = AtomRegistry.getResult(t.registry, importReviewOf(id), { suspendOnWaiting: true }).pipe(
        Effect.orDie
      )
      yield* readNow
      yield* AtomRegistry.getResult(t.registry, importTableOf(id), { suspendOnWaiting: true }).pipe(Effect.orDie)
      yield* settle
      const drawnFrom = () => O.map(t.registry.get(reviewInputOf(id)), ({ createdIds }) => createdIds)
      assertSome(drawnFrom(), [])
      t.press()
      yield* settle
      // The confirm writes the row's item and the review is read again before the confirm is answered.
      yield* Ref.set(written, ["row-2"])
      t.registry.refresh(importReviewOf(id))
      const newer = yield* readNow
      yield* settle
      expect([newer.createdIds, t.confirming()]).toEqual([["row-2"], true])
      assertSome(drawnFrom(), [])
      // Not made after all: the review is the newest one again.
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.fail(
        first.answer,
        AlreadyImported.make({ detail: ReviewFailure.cases.AlreadyImported.make({ fileName: "items.csv" }) })
      )
      yield* settle
      assertSome(drawnFrom(), ["row-2"])
    })
  )

  it.effect(
    "refused because the import moved on is held back, said above the review, until the newer picture is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(63))
      t.press()
      yield* settle
      const asked = t.gets.length
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.fail(
        first.answer,
        DraftMoved.make({ detail: ReviewFailure.cases.MovedConfirm.make({}), change: 1 })
      )
      yield* settle
      expect([t.confirming(), t.heldBack(), page.said, page.went]).toEqual([
        true,
        O.some({ read: false, apart: 0, said: O.none(), samePlace: false, ahead: false }),
        [],
        []
      ])
      expect(t.gets.length).toBe(asked + 1)
      // Pressed while the newer picture is read: the button waits.
      t.press()
      yield* settle
      expect(t.confirms.length).toBe(1)
      const newer = yield* Effect.fromOption(A.last(t.gets))
      yield* Deferred.succeed(newer, t.atChange({ change: 1 }))
      yield* settle
      expect([t.confirming(), t.heldBack()]).toEqual([
        false,
        O.some({ read: true, apart: 0, said: O.none(), samePlace: false, ahead: false })
      ])
      // Confirmed again on the newer change: the words above the review go.
      t.press()
      yield* settle
      expect([t.confirms.length, t.heldBack()]).toEqual([2, O.none()])
    })
  )

  it.effect(
    "refused because the import moved on, asks for the review again and shows its newer counts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(79)
      const model = yield* modelWorld({ importId: id, table, owner, members: [owner] })
      const member = yield* model.memberAs(owner)
      const answered = yield* Ref.make({
        press: PressPicture.make({ seen: 7, shown: "the digest at the press" }),
        decisions: A.empty<DecisionRow>()
      })
      const review: ReviewCall = (...args: Parameters<ReviewCall>) =>
        Effect.zipWith(member.ImportReview(...args), Ref.get(answered), (read, parts) => Struct.assign(read, parts))
      const t = yield* worldOver({ id, model: O.some({ ...member, ImportReview: review }), idleTTL: O.none() })
      t.registry.mount(importReviewOf(id))
      const readNow = AtomRegistry.getResult(t.registry, importReviewOf(id), { suspendOnWaiting: true }).pipe(
        Effect.orDie
      )
      t.registry.mount(currentLiveReviewOf(id))
      const counts = () => O.map(t.registry.get(currentLiveReviewOf(id)), ({ current }) => current.counts)
      const before = yield* readNow
      yield* settle
      expect(before.press.shown).toBe("the digest at the press")
      // The file's one row has a SKU and no name, quantity or cost: it cannot be imported as written.
      assertSome(counts(), {
        rows: 1,
        fileRows: 1,
        ready: 0,
        needs: 1,
        decision: 0,
        cannot: 1,
        out: 0,
        already: 0,
        updates: 0
      })
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      // A colleague leaves the row out while the confirm is out: the server's digest is another one.
      yield* Ref.set(answered, {
        press: PressPicture.make({ seen: 8, shown: "the digest after it" }),
        decisions: [
          DecisionRow.make({
            row: RowId.make("row-2"),
            decision: RowDecision.fromFlags({ out: true }),
            holds: 8,
            by: "mem_marcus"
          })
        ]
      })
      yield* Deferred.fail(
        first.answer,
        DraftMoved.make({ detail: ReviewFailure.cases.MovedConfirm.make({}), change: 8 })
      )
      yield* settle
      const after = yield* readNow
      expect(after.press.shown).toBe("the digest after it")
      // The same row, now left out: nothing is left that needs the person.
      assertSome(counts(), {
        rows: 1,
        fileRows: 1,
        ready: 0,
        needs: 0,
        decision: 0,
        cannot: 0,
        out: 1,
        already: 0,
        updates: 0
      })
    })
  )

  it.effect(
    "refused because a colleague decided a row, waits for the newer change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(80))
      t.press()
      yield* settle
      const asked = t.gets.length
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.fail(
        first.answer,
        DraftMoved.make({ detail: ReviewFailure.cases.MovedConfirm.make({}), change: 1 })
      )
      yield* settle
      expect([t.confirming(), t.heldBack()]).toEqual([
        true,
        O.some({ read: false, apart: 0, said: O.none(), samePlace: false, ahead: false })
      ])
      // The stored rows have not caught up: the read taken anew answers the picture that was refused.
      const behind = yield* Effect.fromOption(A.last(t.gets))
      yield* Deferred.succeed(behind, t.atChange({ change: 0 }))
      yield* settle
      t.press()
      yield* settle
      expect([t.confirming(), t.confirms.length]).toEqual([true, 1])
      // Asked for again by itself, and this time the newer picture is there.
      yield* TestClock.adjust("2 seconds")
      yield* settle
      expect(t.gets.length).toBe(asked + 2)
      const newer = yield* Effect.fromOption(A.last(t.gets))
      yield* Deferred.succeed(newer, t.atChange({ change: 1 }))
      yield* settle
      expect([t.confirming(), t.heldBack()]).toEqual([
        false,
        O.some({ read: true, apart: 0, said: O.none(), samePlace: false, ahead: false })
      ])
      t.press()
      yield* settle
      expect(t.confirms.length).toBe(2)
    })
  )

  it.effect(
    "refused because the import moved on, waits for the review its rows are drawn from, not for the import's view alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(84)
      const model = yield* modelWorld({ importId: id, table, owner, members: [owner] })
      const member = yield* model.memberAs(owner)
      const named = yield* Ref.make(PressPicture.make({ seen: 7, shown: "the digest at the press" }))
      const review: ReviewCall = (...args: Parameters<ReviewCall>) =>
        Effect.zipWith(member.ImportReview(...args), Ref.get(named), (read, press) => Struct.assign(read, { press }))
      const t = yield* worldOver({ id, model: O.some({ ...member, ImportReview: review }), idleTTL: O.none() })
      // The page takes up the first view before it is replaced, or a read of the view is out already at the press.
      yield* settle
      t.registry.set(importViewOf(id), t.atChange({ change: 7 }))
      t.registry.mount(importReviewOf(id))
      const readNow = AtomRegistry.getResult(t.registry, importReviewOf(id), { suspendOnWaiting: true }).pipe(
        Effect.orDie
      )
      yield* readNow
      yield* settle
      expect(t.gets.length).toBe(0)
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.fail(
        first.answer,
        DraftMoved.make({ detail: ReviewFailure.cases.MovedConfirm.make({}), change: 8 })
      )
      yield* settle
      const refused = yield* readNow
      expect(refused.press.seen).toBe(7)
      // The view is the newer one. A press would still name the review's change, the one refused.
      const viewed = yield* Effect.fromOption(A.last(t.gets))
      yield* Deferred.succeed(viewed, t.atChange({ change: 8 }))
      yield* settle
      t.press()
      yield* settle
      expect([t.confirming(), t.confirms.length]).toEqual([true, 1])
      yield* Ref.set(named, PressPicture.make({ seen: 8, shown: "the digest after it" }))
      yield* TestClock.adjust("2 seconds")
      yield* settle
      const newer = yield* readNow
      yield* settle
      expect([newer.press.seen, t.confirming()]).toEqual([8, false])
      t.press()
      yield* settle
      const second = yield* Effect.fromOption(A.last(t.confirms))
      expect([t.confirms.length, second.payload.seen]).toEqual([2, 8])
    })
  )

  it.effect(
    "refused because the import moved on, waits for a slow read taken anew and asks for no other behind it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(86))
      t.press()
      yield* settle
      const asked = t.gets.length
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.fail(
        first.answer,
        DraftMoved.make({ detail: ReviewFailure.cases.MovedConfirm.make({}), change: 1 })
      )
      yield* settle
      yield* TestClock.adjust("2 seconds")
      yield* settle
      expect([t.gets.length, t.confirming()]).toEqual([asked + 1, true])
      const slow = yield* Effect.fromOption(A.last(t.gets))
      yield* Deferred.succeed(slow, t.atChange({ change: 1 }))
      yield* settle
      expect([t.gets.length, t.confirming()]).toEqual([asked + 1, false])
    })
  )

  it.effect(
    "refused because the import moved on, with no newer picture coming, gives the button back with the server's words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(85))
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      const refusal = DraftMoved.make({
        detail: ReviewFailure.cases.MovedConfirm.make({}),
        change: 1
      })
      yield* Deferred.fail(first.answer, refusal)
      yield* settle
      // The read taken anew is never answered.
      const wait = TestClock.adjust("2 seconds").pipe(Effect.andThen(settle))
      yield* Effect.repeat(wait, { times: 3 })
      expect([t.confirming(), t.heldBack()]).toEqual([
        true,
        O.some({ read: false, apart: 0, said: O.none(), samePlace: false, ahead: false })
      ])
      yield* wait
      expect([t.confirming(), t.heldBack()]).toEqual([
        false,
        O.some({ read: true, apart: 0, said: O.some(refusal.reason), samePlace: false, ahead: false })
      ])
      t.press()
      yield* settle
      expect([t.confirms.length, t.heldBack()]).toEqual([2, O.none()])
    })
  )

  it.effect(
    "refused at the change it was pressed on, because a stored item changed, says the server's words and waits for nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(64))
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      const refusal = DraftMoved.make({
        detail: ReviewFailure.cases.ChangedItem.make({ sku: "SHH-9574", name: "Oak Foam Insert, edited" }),
        change: 0
      })
      yield* Deferred.fail(first.answer, refusal)
      yield* settle
      expect([t.confirming(), t.heldBack()]).toEqual([
        false,
        O.some({ read: true, apart: 0, said: O.some(refusal.reason), samePlace: true, ahead: false })
      ])
    })
  )

  it.effect(
    "refused at the change it was pressed on just after the step was left, says why once the person is back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      // The registry lets an idle atom go by the page's own timers, outside the test's clock.
      yield* Effect.acquireRelease(
        Effect.sync(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })),
        () =>
          Effect.sync(() => {
            vi.useRealTimers()
          })
      )
      const pass = (millis: number) =>
        Effect.sync(() => {
          vi.advanceTimersByTime(millis)
        }).pipe(Effect.andThen(settle))
      const t = yield* worldOver({ id: importNo(98), model: O.none(), idleTTL: O.some(400) })
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      t.leave()
      yield* settle
      yield* pass(100)
      const refusal = DraftMoved.make({
        detail: ReviewFailure.cases.ChangedItem.make({ sku: "SHH-9574", name: "Oak Foam Insert, edited" }),
        change: 0
      })
      yield* Deferred.fail(first.answer, refusal)
      yield* settle
      // Longer than the page keeps any atom nobody reads.
      yield* pass(2000)
      t.comeBack()
      yield* settle
      expect(t.heldBack()).toEqual(
        O.some({ read: true, apart: 0, said: O.some(refusal.reason), samePlace: true, ahead: false })
      )
    })
  )

  it.effect(
    "refused for another reason is said, and the button is free again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* world(importNo(66))
      t.press()
      yield* settle
      const first = yield* Effect.fromOption(A.head(t.confirms))
      yield* Deferred.fail(
        first.answer,
        AlreadyImported.make({ detail: ReviewFailure.cases.AlreadyImported.make({ fileName: "items.csv" }) })
      )
      yield* settle
      expect([t.confirming(), t.heldBack(), page.said.length, page.went]).toEqual([false, O.none(), 1, []])
    })
  )

  it.effect(
    "pressed while who is signed in is asked, and answered signed out, sends nothing and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world(importNo(67))
      t.asking()
      t.press()
      yield* settle
      expect([t.confirms.length, t.confirming()]).toEqual([0, true])
      t.signedOut()
      yield* settle
      expect([t.confirms.length, t.confirming(), page.said]).toEqual([0, false, ["Not imported: you are signed out"]])
    })
  )
})

/** The tab the presses below are made in. */
const tab = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f"

/** Leaving row 2 out, as this tab queues it until the server holds it. */
const leavingOut = (id: ImportId) =>
  QueuedReviewAct.make({
    commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
    command: DecideRow.Command.make({
      importId: id,
      row: RowId.make("row-2"),
      step: "leave-row-2-out",
      opening: 0,
      sawGroup: 0,
      covered: false,
      asItReads: false,
      saw: 0,
      sawUndone: 0,
      flags: '{"out":true}',
      madeOn: 0,
      label: "Leave out row 2",
      redoes: O.none(),
      notice: ""
    })
  })

const refusedAs = (outcome: "Held" | "NotSaved") =>
  O.some(QueuedActRefused.make({ outcome, rejection: NotPermitted.make({ required: "editor" }) }))

/**
 * Dana's Review step on an import the model holds, with its read held at change 3 (so a view can stand on either side of
 * it) and `importViewOf` at that read's place, so the tab's queue is all that can hold a press back. `queue` puts what
 * the tab still has to save in place, and `pressImport` does what the page's button does: it stops where
 * `importBlocked` says so, and says whether it did.
 */
const pressing = Effect.fnUntraced(function* (id: ImportId): Effect.fn.Return<
  {
    readonly page: World
    readonly change: number
    readonly queue: (entries: ReadonlyArray<ReviewActEntry>) => void
    /** The import's view, holding the press of the read at `seen`. */
    readonly viewed: (parts: { readonly change: number; readonly seen: number }) => ImportView
    /** The confirm itself, as the region asks for it once nothing blocks it. */
    readonly commit: () => void
    readonly pressImport: () => boolean
    /** What the page looked for on the screen, to take the person there. */
    readonly lookedFor: ReadonlyArray<string>
  },
  never,
  Scope.Scope
> {
  const { storage } = yield* installTabStorage()
  storage.setItem("inventory:tab", tab)
  const model = yield* modelWorld({ importId: id, table, owner, members: [owner] })
  const member = yield* model.memberAs(owner)
  const review: ReviewCall = (...args: Parameters<ReviewCall>) =>
    Effect.map(member.ImportReview(...args), (read) =>
      Struct.assign(read, {
        place: Struct.assign(read.place, { change: 3 }),
        press: Struct.assign(read.press, { seen: 3 })
      })
    )
  // A decision pressed here is sent and never answered.
  const DecideRow: MemberClient["DecideRow"] = () => Effect.never
  const t = yield* worldOver({ id, model: O.some({ ...member, ImportReview: review, DecideRow }), idleTTL: O.none() })
  const lookedFor: Array<string> = []
  vi.stubGlobal("CSS", { escape: (text: string) => text })
  vi.stubGlobal("document", {
    querySelector: (selector: string) => {
      lookedFor.push(selector)
      return null
    }
  })
  t.registry.mount(importReviewOf(id))
  const read = yield* AtomRegistry.getResult(t.registry, importReviewOf(id), { suspendOnWaiting: true }).pipe(
    Effect.orDie
  )
  // The page takes up the view `worldOver` gave it first. Replaced before that, the view counts as an old answer (it is
  // stamped on the test's clock), and a read of it is already out when a test presses Import.
  yield* settle
  const viewed = (parts: { readonly change: number; readonly seen: number }) =>
    t.atChange({
      change: parts.change,
      press: O.some(PressPicture.make({ seen: parts.seen, shown: "the review's digest" }))
    })
  t.registry.set(importViewOf(id), viewed({ change: 0, seen: read.place.change }))
  yield* settle
  const key = reviewQueueKey({ organizationId: owner.organizationId, memberId: owner.id, importId: id, tab })
  const commit = () => commitReview({ registry: t.registry, id, pressConfirm: t.press })
  return {
    page: t,
    change: read.place.change,
    queue: (entries) => t.registry.set(tabQueueOf(key), O.some(entries)),
    viewed,
    commit,
    pressImport: () => {
      const blocked = importBlocked({ registry: t.registry, id })
      if (!blocked) commit()
      return blocked
    },
    lookedFor
  }
})

const unsaved = "A decision above the review is not saved. Settle it there, then press Import again."
const notReadBack = "Nothing was imported yet: the import is still being read. Press Import again in a moment."

describe("Import pressed while this tab still has a decision to save", () => {
  it.effect.each([
    {
      state: "waiting to be sent",
      id: importNo(70),
      why: unsaved,
      entry: (act: QueuedReviewAct) => ActWaiting.make({ act })
    },
    {
      state: "sent and not answered",
      id: importNo(71),
      why: unsaved,
      entry: (act: QueuedReviewAct) => ActSent.make({ act })
    },
    {
      // Breaks when `importBlocked` takes every act in the queue for one that is not saved.
      state: "saved and not in the review yet",
      id: importNo(82),
      why: notReadBack,
      entry: (act: QueuedReviewAct) => ActSaved.make({ act, change: 4 })
    },
    {
      state: "held for the person",
      id: importNo(72),
      why: unsaved,
      entry: (act: QueuedReviewAct) => ActHeld.make({ act, refusal: refusedAs("Held") })
    },
    {
      state: "marked not saved",
      id: importNo(73),
      why: unsaved,
      entry: (act: QueuedReviewAct) => ActNotSaved.make({ act, refusal: refusedAs("NotSaved") })
    }
  ])(
    "$state: no confirm is sent, and one is once the queue is clear",
    Effect.fnUntraced(function* ({ entry, id, why }): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* pressing(id)
      t.queue([entry(leavingOut(id))])
      expect(t.pressImport()).toBe(true)
      yield* settle
      expect([t.page.confirms.length, t.page.confirming()]).toEqual([0, false])
      expect(t.lookedFor).toEqual([`[data-review-waiting="${id}"]`])
      // A held press is never silent: nothing on this screen could be scrolled to, and the person still reads why.
      expect(page.refused).toEqual([["Nothing was imported", { description: why }]])
      // The confirm refuses by itself too, whoever asks for it.
      t.commit()
      yield* settle
      expect(t.page.confirms.length).toBe(0)
      t.queue(ReviewActEntry.Collection.empty)
      expect(t.pressImport()).toBe(false)
      yield* settle
      expect(t.page.confirms.length).toBe(1)
    })
  )

  it.effect(
    "says a decision is still being saved while the server has not answered it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(79)
      const t = yield* pressing(id)
      t.queue(ReviewActEntry.Collection.empty)
      t.page.registry.mount(liveReviewWaitingOf(id))
      t.page.registry.set(
        liveReviewPressOf(id),
        Act.cases.Row.make({
          type: "Row",
          step: "leave-row-2-out",
          row: "row-2",
          label: "Leave out row 2",
          decision: ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
        })
      )
      yield* settle
      expect(t.page.registry.get(liveReviewWaitingOf(id))).toBe(1)
      expect(t.pressImport()).toBe(true)
      expect(page.refused).toEqual([
        ["Nothing was imported", { description: "A decision is still being saved. Press Import again in a moment." }]
      ])
      expect(t.page.confirms.length).toBe(0)
    })
  )

  // Breaks when `importBlocked` or `commitReview` no longer asks what this device's offline workspace still holds.
  it.effect(
    "sends nothing while this device has offline choices the import lacks, and confirms once it has them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(77)
      const t = yield* pressing(id)
      t.queue(ReviewActEntry.Collection.empty)
      const { registry } = t.page
      registry.set(deviceChoices, O.some({ importId: id, left: 2, omitted: 2, offered: true }))
      expect(t.pressImport()).toBe(true)
      t.commit()
      yield* settle
      expect(page.refused).toEqual([
        [
          "Nothing was imported",
          {
            description:
              "2 choices or undos you made on this device may not be in this import yet. Settle them in the offline workspace, then press Import again."
          }
        ]
      ])
      expect(t.page.confirms.length).toBe(0)
      expect(t.lookedFor).toEqual([`[data-device-choices="${id}"]`])
      // Another import on this device, and choices that came too late, hold nothing back.
      registry.set(deviceChoices, O.some({ importId: importNo(78), left: 2, omitted: 2, offered: true }))
      expect(registry.get(deviceWaitingOf(id))).toBe(0)
      registry.set(deviceChoices, O.some({ importId: id, left: 0, omitted: 1, offered: true }))
      expect(t.pressImport()).toBe(false)
      yield* settle
      expect(t.page.confirms.length).toBe(1)
    })
  )

  it.effect(
    "sends nothing before the tab's queue is read, and confirms once it is read and empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* pressing(importNo(74))
      t.pressImport()
      yield* settle
      expect(t.page.confirms.length).toBe(0)
      t.queue(ReviewActEntry.Collection.empty)
      t.pressImport()
      yield* settle
      expect(t.page.confirms.length).toBe(1)
    })
  )

  // Nothing is ever dropped without a word: the page says nothing was imported and why, and the button waits.
  const isRead = HeldBack.make({ read: true, said: O.none() })
  const beingRead = HeldBack.make({ read: false, said: O.none() })

  it.effect(
    "with the import's view behind the review read, says so, asks for the view again and confirms once the two agree",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(75)
      const t = yield* pressing(id)
      t.queue(ReviewActEntry.Collection.empty)
      t.page.registry.set(importViewOf(id), t.viewed({ change: t.change - 1, seen: t.change - 1 }))
      const asked = t.page.gets.length
      t.pressImport()
      yield* settle
      expect([t.page.confirms.length, t.page.gets.length]).toEqual([0, asked + 1])
      // The rows on screen are the newest already, so it does not say that the import changed under the person; and the
      // button waits without reading "Importing".
      expect([t.page.confirming(), t.page.writing(), t.page.heldBack()]).toEqual([
        true,
        false,
        O.some(HeldBack.make(Struct.assign(beingRead, { ahead: true })))
      ])
      const newer = yield* Effect.fromOption(A.last(t.page.gets))
      yield* Deferred.succeed(newer, t.viewed({ change: t.change, seen: t.change }))
      yield* settle
      expect([t.page.confirming(), t.page.heldBack()]).toEqual([
        false,
        O.some(HeldBack.make(Struct.assign(isRead, { ahead: true })))
      ])
      t.pressImport()
      yield* settle
      expect(t.page.confirms.length).toBe(1)
    })
  )

  it.effect(
    "with the review read behind the import's view, gives the button back with words where no newer review comes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(76)
      const t = yield* pressing(id)
      t.queue(ReviewActEntry.Collection.empty)
      t.page.registry.set(importViewOf(id), t.viewed({ change: t.change + 1, seen: t.change + 1 }))
      t.pressImport()
      yield* settle
      expect([t.page.confirms.length, t.page.confirming(), t.page.heldBack()]).toEqual([0, true, O.some(beingRead)])
      yield* Effect.repeat(TestClock.adjust("2 seconds").pipe(Effect.andThen(settle)), { times: 5 })
      expect([t.page.confirms.length, t.page.confirming(), t.page.heldBack()]).toEqual([
        0,
        false,
        O.some(HeldBack.make({ read: true, said: O.some("Try again in a moment.") }))
      ])
    })
  )

  it.effect(
    "keeps what it says of a held press for a visit that comes back while it waits, and not once it has settled",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const id = importNo(83)
      const t = yield* pressing(id)
      t.queue(ReviewActEntry.Collection.empty)
      t.page.registry.set(importViewOf(id), t.viewed({ change: t.change - 1, seen: t.change - 1 }))
      t.pressImport()
      yield* settle
      t.page.leave()
      yield* settle
      const leaveAgain = t.page.comeBack()
      yield* settle
      expect([t.page.confirming(), O.isSome(t.page.heldBack())]).toEqual([true, true])
      const newer = yield* Effect.fromOption(A.last(t.page.gets))
      yield* Deferred.succeed(newer, t.viewed({ change: t.change, seen: t.change }))
      yield* settle
      expect([t.page.confirming(), O.isSome(t.page.heldBack())]).toEqual([false, true])
      leaveAgain()
      yield* settle
      t.page.comeBack()
      yield* settle
      expect([t.page.confirming(), t.page.heldBack()]).toEqual([false, O.none()])
    })
  )

  it.effect(
    "with a view that names no press, says that nothing was imported and to try again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(78)
      const t = yield* pressing(id)
      t.queue(ReviewActEntry.Collection.empty)
      t.page.registry.set(importViewOf(id), t.page.atChange({ change: t.change, press: O.none() }))
      const asked = t.page.gets.length
      t.pressImport()
      yield* settle
      expect([t.page.confirms.length, t.page.gets.length, t.page.confirming(), t.page.heldBack()]).toEqual([
        0,
        asked + 1,
        false,
        O.some(HeldBack.make({ read: true, said: O.some("Try again in a moment.") }))
      ])
    })
  )

  it.effect(
    "with a read of the import's view already out, asks once more behind it and confirms only on a view that agrees",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const t = yield* pressing(importNo(77))
      t.queue(ReviewActEntry.Collection.empty)
      const behind = t.viewed({ change: t.change - 1, seen: t.change - 1 })
      t.page.registry.set(importViewOf(importNo(77)), behind)
      const asked = t.page.gets.length
      t.pressImport()
      yield* settle
      // Pressed again while that read is out: nothing goes beside it.
      t.pressImport()
      yield* settle
      expect([t.page.confirms.length, t.page.gets.length]).toEqual([0, asked + 1])
      const out = yield* Effect.fromOption(A.last(t.page.gets))
      yield* Deferred.succeed(out, behind)
      yield* settle
      expect([t.page.confirms.length, t.page.gets.length]).toEqual([0, asked + 2])
      const newer = yield* Effect.fromOption(A.last(t.page.gets))
      yield* Deferred.succeed(newer, t.viewed({ change: t.change, seen: t.change }))
      yield* settle
      t.pressImport()
      yield* settle
      expect(t.page.confirms.length).toBe(1)
    })
  )
})
