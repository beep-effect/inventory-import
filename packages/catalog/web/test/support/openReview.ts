/**
 * The Review step of one import, open in Ana's browser against a real catalog in memory. Every review it asks for is
 * counted, and answered only when the test lets it land.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import type * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as Socket from "effect/socket/Socket"

import { RowPlace } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { latestChange } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { notThere } from "@inventory/catalog-domain/Import/ImportReader.rules"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { followMatchReviewOf, importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import {
  followLiveReviewOf,
  liveReviewDecisionsOf,
  liveReviewHistoryOf,
  liveReviewNotSavedOf,
  liveReviewPressOf,
  liveReviewWaitingOf
} from "@inventory/catalog-web/Review/LiveReview.atoms"
import { settle } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ActPart } from "@inventory/review/Draft/values/ActPart.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"

import { emptyTable, importId, registryOnTestClock, registryStart, viewAt } from "./catalog.ts"
import { modelWorld } from "./modelWorld.ts"
import { installTabStorage } from "./tabStorage.ts"

const memberNamed = (name: string) =>
  Member.make({
    id: MemberId.make(`mem_${name}`),
    name,
    role: "editor",
    organizationId: OrganizationId.make("org_prairie"),
    organizationName: "Prairie"
  })
export const ana = memberNamed("ana")
export const ben = memberNamed("ben")

type SaveCall = ReturnType<Context.Service.Shape<typeof CatalogMemberApi.Client>["DecideRow"]>
type UndoCall = ReturnType<Context.Service.Shape<typeof CatalogMemberApi.Client>["UndoRowStep"]>
type GroupCall = ReturnType<Context.Service.Shape<typeof CatalogMemberApi.Client>["DecideGroup"]>
type StepsCall = ReturnType<Context.Service.Shape<typeof CatalogMemberApi.Client>["MySteps"]>
type ReviewCall = ReturnType<Context.Service.Shape<typeof CatalogMemberApi.Client>["ImportReview"]>

/** The connection was lost before the answer: it may pass by itself, and is asked again. */
const connectionLost = Effect.fail(
  RpcClientError.RpcClientError.make({ reason: Socket.SocketReadError.make({ cause: "The connection was lost." }) })
)
/** An answer came that the client cannot read. Two more tries follow soon, and then no more. */
export const answerUnreadable = Effect.fail(
  RpcClientError.RpcClientError.make({
    reason: RpcClientError.RpcClientDefect.make({ message: "Received an unreadable answer.", cause: undefined })
  })
)
/** The server's handler died of a fault it does not name, which arrives as a defect. */
export const serverBroke: Effect.Effect<never> = Effect.die(
  Invariant.make({ message: "The handler of the review met a fault it does not name." })
)

/** Ana's browser over an import, each of its reviews read when it is asked for and answered when the test lets it land. */
export const browser = Effect.gen(function* () {
  const { storage } = yield* installTabStorage()
  const world = yield* modelWorld({ importId, table: emptyTable, owner: ana, members: [ana, ben] })
  const sender = yield* world.memberAs(ana)
  const otherTab = yield* world.memberAs(ana)
  const colleague = yield* world.memberAs(ben)
  const refusing = yield* Ref.make(false)
  const lost = yield* Ref.make(false)
  const failure = yield* Ref.make<Effect.Effect<never, Effect.Error<ReviewCall>>>(connectionLost)
  const savesHang = yield* Ref.make(false)
  const answersLost = yield* Ref.make(false)
  let saves = 0
  let presses = 0
  const demoted = yield* Ref.make(false)
  const rowsOnTheWay = yield* Ref.make(false)
  const unheard = yield* Ref.make(false)
  const historyAnswers = yield* Ref.make<Effect.Effect<void, Effect.Error<StepsCall>>>(Effect.void)
  const historyBehind = yield* Ref.make(false)
  const historyThrough = yield* Ref.make(Infinity)
  let histories = 0
  const rowsArrive = yield* Deferred.make<void>()
  const out: Array<{ readonly lands: Deferred.Deferred<void>; readonly ended: Deferred.Deferred<void> }> = []
  const client = Struct.assign(sender, {
    ImportReview: Effect.fnUntraced(function* (
      ...asked: Parameters<typeof sender.ImportReview>
    ): Effect.fn.Return<Effect.Success<ReviewCall>, Effect.Error<ReviewCall>, Effect.Services<ReviewCall>> {
      const one = { lands: yield* Deferred.make<void>(), ended: yield* Deferred.make<void>() }
      out.push(one)
      const behind = (yield* Ref.get(rowsOnTheWay)) ? 1 : 0
      const through = yield* Ref.get(historyThrough)
      return yield* sender.ImportReview(...asked).pipe(
        Effect.tap(Deferred.await(one.lands)),
        Effect.map((read) =>
          Struct.assign(read, {
            place: DraftPlace.make({
              change: Math.min(read.place.change - behind, through),
              standing: read.place.standing
            })
          })
        ),
        Effect.tap(
          refusing.pipe(
            Ref.get,
            Effect.flatMap((refuses) => (refuses ? notThere : Effect.void))
          )
        ),
        Effect.tap(
          lost.pipe(
            Ref.get,
            Effect.flatMap((isLost) => (isLost ? failure.pipe(Ref.get, Effect.flatten) : Effect.void))
          )
        ),
        Effect.ensuring(Deferred.succeed(one.ended, undefined))
      )
    }),
    MySteps: Object.assign(
      Effect.fnUntraced(function* (
        ...asked: Parameters<typeof sender.MySteps>
      ): Effect.fn.Return<Effect.Success<StepsCall>, Effect.Error<StepsCall>, Effect.Services<StepsCall>> {
        histories += 1
        yield* historyAnswers.pipe(Ref.get, Effect.flatten)
        const page = yield* sender.MySteps(...asked)
        const isBehind =
          (yield* Ref.get(historyBehind)) &&
          !O.exists(O.fromNullishOr(asked[1]?.atLeast), (saves) => A.isArrayNonEmpty(A.ensure(saves)))
        const through = yield* Ref.get(historyThrough)
        const reached = A.filter(page.entries, (step) => latestChange(step) <= through)
        return Struct.assign(page, { entries: isBehind ? A.drop(reached, 1) : reached })
      }),
      { pages: sender.MySteps.pages, entries: sender.MySteps.entries }
    ),
    DecideRow: Effect.fnUntraced(function* (
      ...pressed: Parameters<typeof sender.DecideRow>
    ): Effect.fn.Return<Effect.Success<SaveCall>, Effect.Error<SaveCall>, Effect.Services<SaveCall>> {
      saves += 1
      if (yield* Ref.get(demoted)) return yield* NotPermitted.make({ required: "editor" })
      if (yield* Ref.get(savesHang)) return yield* Effect.never
      const saved = yield* Effect.tap(sender.DecideRow(...pressed), () => world.drain)
      return (yield* Ref.get(answersLost)) ? yield* Effect.never : saved
    }),
    UndoRowStep: Effect.fnUntraced(function* (
      ...pressed: Parameters<typeof sender.UndoRowStep>
    ): Effect.fn.Return<Effect.Success<UndoCall>, Effect.Error<UndoCall>, Effect.Services<UndoCall>> {
      if (yield* Ref.get(demoted)) return yield* NotPermitted.make({ required: "editor" })
      return yield* Effect.tap(sender.UndoRowStep(...pressed), () => world.drain)
    }),
    DecideGroup: Effect.fnUntraced(function* (
      ...pressed: Parameters<typeof sender.DecideGroup>
    ): Effect.fn.Return<Effect.Success<GroupCall>, Effect.Error<GroupCall>, Effect.Services<GroupCall>> {
      if (yield* Ref.get(demoted)) return yield* NotPermitted.make({ required: "editor" })
      return yield* Effect.tap(sender.DecideGroup(...pressed), () => world.drain)
    }),
    // Every act is heard twice under its number, as a group's is: once counted, and once its rows have arrived.
    ImportActs: Struct.assign(sender.ImportActs, {
      watch: (...followed: Parameters<typeof sender.ImportActs.watch>) =>
        sender.ImportActs.watch(...followed).pipe(
          Stream.filterEffect(() => unheard.pipe(Ref.get, Effect.map(Bool.not))),
          Stream.flatMap(
            (counted) =>
              Deferred.await(rowsArrive).pipe(
                Effect.as(Struct.assign(counted, { cursor: counted.cursor + 1 })),
                Stream.fromEffect,
                (decided) => Stream.concat(Stream.succeed(counted), decided)
              ),
            { concurrency: "unbounded" }
          )
        )
    })
  })
  let views = 0
  const registries = registryOnTestClock({
    ...registryStart,
    signedIn: O.some(Atom.make(O.some(ana))),
    model: O.some(client),
    watchedOn: O.some(client),
    endpoints: {
      imports: {
        get: () =>
          Effect.sync(() => {
            views += 1
            return viewAt({ change: views })
          })
      }
    }
  })
  const heard = Effect.andThen(world.drain, settle)
  /** Lets each of these reviews land: the model's own read of one takes as long as the machine does. */
  const landing = (reviews: typeof out) =>
    Effect.forEach(
      [...reviews],
      ({ lands, ended }) => Deferred.succeed(lands, undefined).pipe(Effect.andThen(Deferred.await(ended))),
      { concurrency: 1, discard: true }
    ).pipe(Effect.andThen(settle))
  const decidedBy = Effect.fnUntraced(function* ({
    client,
    tab,
    row,
    saw,
    sawUndone,
    flags
  }: {
    readonly client: typeof colleague
    readonly tab: string
    readonly row: number
    readonly saw: number
    readonly sawUndone: number
    readonly flags: string
  }): Effect.fn.Return<void> {
    yield* client
      .DecideRow({
        importId,
        row: RowId.make(`row-${row}`),
        step: `${tab}-${row}-${saw}`,
        sawGroup: 0,
        covered: false,
        asItReads: false,
        opening: 0,
        saw,
        sawUndone,
        flags,
        madeOn: 0,
        label: "Leave out",
        redoes: O.none(),
        notice: ""
      })
      .pipe(Effect.orDie)
    yield* heard
  })
  const byColleague = (act: Omit<Parameters<typeof decidedBy>[0], "client" | "tab">) =>
    decidedBy({ ...act, client: colleague, tab: "ben" })
  const model = {
    refusing,
    /** While true, no review's answer arrives: the connection is lost, or what `failure` says instead. */
    lost,
    failure,
    /** How many times a decision of Ana's was sent. */
    sent: () => saves,
    /** While true, a review is read before a group act's rows arrived, so it answers the change before the act. */
    rowsOnTheWay,
    /** While true, the pages hear of no act: what tells them of one is down. */
    unheard,
    /** What the undo history waits for before it answers, or fails with. */
    historyAnswers,
    /** While true, a history asked for without a save's receipt is from before the newest step. */
    historyBehind,
    /**
     * The last change the undo history reaches, and a review too: the server gives both one place. It stops before a
     * group act whose rows are still on their way, whatever was saved after it and whichever save they wait for.
     */
    historyThrough,
    /** How many times the undo history was asked for. */
    historiesAsked: () => histories,
    /** The rows arrive: each act is heard again under the same number. */
    rowsArrive: Deferred.succeed(rowsArrive, undefined).pipe(Effect.andThen(heard)),
    /** While true, Ana may not decide any more: each of her saves is refused. */
    demoted,
    /** While true, no save of Ana's is ever answered. */
    savesHang,
    /** While true, a save of Ana's is stored and its answer never arrives. */
    answersLost,
    /** Ben asks for suggestions, and the pages hear that the pass has ended. */
    suggested: colleague
      .RecordSuggestion({ importId }, { commandId: "ben-suggests" })
      .pipe(Effect.orDie, Effect.andThen(heard)),
    /** Lets only the review asked for last land. */
    landLast: Effect.suspend(() => landing(A.takeRight(out, 1))),
    /** How many reviews were asked for so far. */
    asked: () => out.length,
    /** How many times the import's own view was. */
    viewed: () => views,
    /** Lets every review asked for so far land. */
    land: Effect.suspend(() => landing(out)),
    /** Ben leaves a row out, having seen nothing decided on it, and the pages hear of it. */
    decided: (row: number) => byColleague({ row, saw: 0, sawUndone: 0, flags: '{"out":true}' }),
    /** Ana leaves a row out in another tab of hers, and the pages hear of it. */
    decidedInOtherTab: (row: number) =>
      decidedBy({ client: otherTab, tab: "ana-other", row, saw: 0, sawUndone: 0, flags: '{"out":true}' }),
    /** Ben leaves a row out, having seen the decision on it taken back, and the pages hear of it. */
    decidedAfterUndo: (seen: { readonly row: number; readonly sawUndone: number }) =>
      byColleague({ ...seen, saw: 0, flags: '{"out":true}' }),
    /** Ben puts a row back that he saw decided at a change, and the pages hear of it. */
    putBackByColleague: (seen: { readonly row: number; readonly saw: number }) =>
      byColleague({ ...seen, sawUndone: 0, flags: "{}" })
  }

  /** Ana's browser on this import: opened again, as after a reload, it finds what the page before it kept. */
  const page = Effect.map(registries, (registry) => {
    const mounted = <A>(atom: Atom.Atom<A>) =>
      Effect.acquireRelease(
        Effect.sync(() => registry.mount(atom)),
        (release) => Effect.sync(release)
      )
    const allMounted = (atoms: ReadonlyArray<Atom.Atom<unknown>>) =>
      Effect.forEach(atoms, (atom) => mounted(atom), { concurrency: 1, discard: true }).pipe(Effect.andThen(heard))
    const reading = allMounted([importViewOf(importId), importReviewOf(importId)])
    const reviewing = allMounted([followLiveReviewOf(importId), followMatchReviewOf(importId)])
    /** Ana decides a row on this page, and its save is on the way or read back. */
    const decides = (press: Pick<Act.Row, "decision" | "label"> & { readonly row: number }) =>
      Effect.sync(() => {
        presses += 1
        const act = { type: "Row", step: `ana-${presses}`, row: `row-${press.row}` } as const
        registry.set(liveReviewPressOf(importId), Act.cases.Row.make({ ...act, ...Struct.omit(press, ["row"]) }))
      }).pipe(Effect.andThen(heard))
    return Struct.assign(model, {
      registry,
      /** Ana leaves a row out on this page. */
      pressed: (row: number) =>
        decides({
          row,
          label: `Leave out row ${row}`,
          decision: ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
        }),
      /** Ana puts a row back on this page. */
      putBack: (row: number) => decides({ row, label: `Put back row ${row}`, decision: ReviewDecision.make({}) }),
      /** Ana corrects a row's name on this page. */
      renamed: (row: number) =>
        decides({ row, label: `Rename row ${row}`, decision: ReviewDecision.make({ edits: { name: "Hex bolt" } }) }),
      /** Ana leaves rows out with one press. */
      pressedGroup: (rows: ReadonlyArray<number>) =>
        Effect.sync(() => {
          presses += 1
          const named = A.map(rows, (row) => `row-${row}`)
          registry.set(
            liveReviewPressOf(importId),
            Act.group({
              step: `ana-${presses}`,
              label: `Leave out ${rows.length}`,
              parts: [ActPart.make({ patch: { kind: "LeaveOut" }, rows: named })]
            })
          )
        }).pipe(Effect.andThen(heard)),
      /** Ana takes her last step back on this page. */
      undone: Effect.gen(function* () {
        const history = liveReviewHistoryOf(importId)
        const step = yield* Effect.fromOption(A.head(registry.get(history.stacks).undo)).pipe(Effect.orDie)
        registry.set(history.onPress, { step, direction: "Undo" })
        yield* heard
      }),
      /** The change of the step the page's Undo takes back, where it offers one. */
      offered: () =>
        A.head(registry.get(liveReviewHistoryOf(importId).stacks).undo).pipe(O.map(({ change }) => change)),
      /** How many of Ana's decisions Import waits for: those not saved, and those no review on screen holds yet. */
      holding: () => registry.get(liveReviewWaitingOf(importId)),
      /** How many of Ana's decisions the page says are not saved. */
      notSaved: () => registry.get(liveReviewNotSavedOf(importId)),
      /** Whether the page draws a row as left out. */
      isOut: (row: number) =>
        registry.get(liveReviewDecisionsOf(importId)).pipe(
          O.flatMap(R.get(`row-${row}`)),
          O.exists(({ place }) => RowPlace.guards.LeftOut(place))
        ),
      /** The Review step drawn: its review and both followers of the import, until the scope closes. */
      drawn: Effect.andThen(reading, reviewing),
      /** The import's view and its review, which the Match step reads too. */
      reading,
      /** What the Review step follows of the import, until the scope closes. */
      reviewing,
      /** What the Match step follows of it. */
      matching: mounted<unknown>(followMatchReviewOf(importId)).pipe(Effect.andThen(heard))
    })
  })
  return { page, storage }
})

/** Ana's page on an import, opened once. */
export const opened = Effect.flatMap(browser, ({ page }) => page)

/** The change the review on screen includes, and whether another is on its way. */
export const shown = (registry: AtomRegistry.AtomRegistry) => {
  const now = registry.get(importReviewOf(importId))
  return {
    change: now.pipe(
      AsyncResult.value,
      O.map(({ place }) => place.change)
    ),
    waiting: now.waiting
  }
}
