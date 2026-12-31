/**
 * How often an open Review step asks for its review. A request may take many seconds, so what the page hears while one
 * is out must not end it, and must not be lost either: the answer that lands is compared with what was heard, and the
 * review is asked for once more only where it is behind.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, beforeEach, vi } from "vitest"

import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { notThere } from "@inventory/catalog-domain/Import/ImportReader.rules"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { askImportAgain, followMatchReviewOf, importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import {
  followLiveReviewOf,
  liveReviewPressOf,
  liveReviewWaitingOf
} from "@inventory/catalog-web/Review/LiveReview.atoms"
import { settle } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"

import { emptyTable, importId, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { modelWorld } from "../support/modelWorld.ts"
import { installTabStorage } from "../support/tabStorage.ts"

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget())
})
afterEach(() => vi.unstubAllGlobals())

const memberNamed = (name: string) =>
  Member.make({
    id: MemberId.make(`mem_${name}`),
    name,
    role: "editor",
    organizationId: OrganizationId.make("org_prairie"),
    organizationName: "Prairie"
  })
const ana = memberNamed("ana")
const ben = memberNamed("ben")

type SaveCall = ReturnType<Context.Service.Shape<typeof CatalogMemberApi.Client>["DecideRow"]>
type ReviewCall = ReturnType<Context.Service.Shape<typeof CatalogMemberApi.Client>["ImportReview"]>

/** Ana's page on an import, each of its reviews read when it is asked for and answered when the test lets it land. */
const opened = Effect.gen(function* () {
  yield* installTabStorage()
  const world = yield* modelWorld({ importId, table: emptyTable, owner: ana, members: [ana, ben] })
  const sender = yield* world.memberAs(ana)
  const colleague = yield* world.memberAs(ben)
  const refusing = yield* Ref.make(false)
  const demoted = yield* Ref.make(false)
  const rowsOnTheWay = yield* Ref.make(false)
  const rowsArrive = yield* Deferred.make<void>()
  const out: Array<{ readonly lands: Deferred.Deferred<void>; readonly ended: Deferred.Deferred<void> }> = []
  const client = Struct.assign(sender, {
    ImportReview: Effect.fnUntraced(function* (
      ...asked: Parameters<typeof sender.ImportReview>
    ): Effect.fn.Return<Effect.Success<ReviewCall>, Effect.Error<ReviewCall>, Effect.Services<ReviewCall>> {
      const one = { lands: yield* Deferred.make<void>(), ended: yield* Deferred.make<void>() }
      out.push(one)
      const behind = (yield* Ref.get(rowsOnTheWay)) ? 1 : 0
      return yield* sender.ImportReview(...asked).pipe(
        Effect.tap(Deferred.await(one.lands)),
        Effect.map((read) =>
          Struct.assign(read, {
            place: DraftPlace.make({ change: read.place.change - behind, standing: read.place.standing })
          })
        ),
        Effect.tap(
          refusing.pipe(
            Ref.get,
            Effect.flatMap((refuses) => (refuses ? notThere : Effect.void))
          )
        ),
        Effect.ensuring(Deferred.succeed(one.ended, undefined))
      )
    }),
    DecideRow: Effect.fnUntraced(function* (
      ...pressed: Parameters<typeof sender.DecideRow>
    ): Effect.fn.Return<Effect.Success<SaveCall>, Effect.Error<SaveCall>, Effect.Services<SaveCall>> {
      if (yield* Ref.get(demoted)) return yield* NotPermitted.make({ required: "editor" })
      return yield* Effect.tap(sender.DecideRow(...pressed), () => world.drain)
    }),
    // Every act is heard twice under its number, as a group's is: once counted, and once its rows have arrived.
    ImportActs: Struct.assign(sender.ImportActs, {
      watch: (...followed: Parameters<typeof sender.ImportActs.watch>) =>
        sender.ImportActs.watch(...followed).pipe(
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
  const registry = yield* registryOnTestClock({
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
  const mounted = <A>(atom: Atom.Atom<A>) =>
    Effect.acquireRelease(
      Effect.sync(() => registry.mount(atom)),
      (release) => Effect.sync(release)
    )
  const allMounted = (atoms: ReadonlyArray<Atom.Atom<unknown>>) =>
    Effect.forEach(atoms, (atom) => mounted(atom), { concurrency: 1, discard: true }).pipe(Effect.andThen(heard))
  const reading = allMounted([importViewOf(importId), importReviewOf(importId)])
  const reviewing = allMounted([followLiveReviewOf(importId), followMatchReviewOf(importId)])
  return {
    registry,
    refusing,
    /** While true, a review is read before a group act's rows arrived, so it answers the change before the act. */
    rowsOnTheWay,
    /** The rows arrive: each act is heard again under the same number. */
    rowsArrive: Deferred.succeed(rowsArrive, undefined).pipe(Effect.andThen(heard)),
    /** While true, Ana may not decide any more: each of her saves is refused. */
    demoted,
    /** Ana leaves a row out on this page, and its save is on the way or read back. */
    pressed: (row: number) =>
      Effect.andThen(
        Effect.sync(() =>
          registry.set(
            liveReviewPressOf(importId),
            Act.cases.Row.make({
              type: "Row",
              step: `ana-${row}`,
              row: `row-${row}`,
              label: `Leave out row ${row}`,
              decision: ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
            })
          )
        ),
        heard
      ),
    /** How many of Ana's decisions are not saved. */
    unsaved: () => registry.get(liveReviewWaitingOf(importId)),
    /** Lets only the review asked for last land. */
    landLast: Effect.suspend(() =>
      O.match(A.last(out), {
        onNone: () => Effect.void,
        onSome: ({ lands, ended }) => Deferred.succeed(lands, undefined).pipe(Effect.andThen(Deferred.await(ended)))
      })
    ).pipe(Effect.andThen(settle)),
    /** How many reviews were asked for so far. */
    asked: () => out.length,
    /** How many times the import's own view was. */
    viewed: () => views,
    /** The Review step drawn: its review and both followers of the import, until the scope closes. */
    drawn: Effect.andThen(reading, reviewing),
    /** The import's view and its review, which the Match step reads too. */
    reading,
    /** What the Review step follows of the import, until the scope closes. */
    reviewing,
    /** What the Match step follows of it. */
    matching: mounted<unknown>(followMatchReviewOf(importId)).pipe(Effect.andThen(heard)),
    /** Lets every review asked for so far land: the model's own read of each takes as long as the machine does. */
    land: Effect.suspend(() =>
      Effect.forEach(
        [...out],
        ({ lands, ended }) => Deferred.succeed(lands, undefined).pipe(Effect.andThen(Deferred.await(ended))),
        { concurrency: 1, discard: true }
      )
    ).pipe(Effect.andThen(settle)),
    /** Ben decides a row, and the page hears of it. */
    decided: Effect.fnUntraced(function* (row: number): Effect.fn.Return<void> {
      yield* colleague
        .DecideRow({
          importId,
          row: RowId.make(`row-${row}`),
          step: `ben-${row}`,
          sawGroup: 0,
          covered: false,
          asItReads: false,
          opening: 0,
          saw: 0,
          sawUndone: 0,
          flags: '{"out":true}',
          madeOn: 0,
          label: "Leave out",
          redoes: O.none(),
          notice: ""
        })
        .pipe(Effect.orDie)
      yield* heard
    })
  }
})

/** The change the review on screen includes, and whether another is on its way. */
const shown = (registry: AtomRegistry.AtomRegistry) => {
  const now = registry.get(importReviewOf(importId))
  return {
    change: now.pipe(
      AsyncResult.value,
      O.map(({ place }) => place.change)
    ),
    waiting: now.waiting
  }
}

it.effect(
  "is asked for once on opening, though the page hears the import's last act and its matching meanwhile",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.decided(2)
    yield* page.drawn
    expect(page.asked()).toBe(1)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
    expect(page.asked()).toBe(1)
  })
)

it.effect(
  "is asked for once on opening an import nobody has decided anything on",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(0), waiting: false })
    expect(page.asked()).toBe(1)
  })
)

it.effect.each([
  { act: "came while the person was on Match", before: false, asks: 2 },
  { act: "is in the answer already", before: true, asks: 1 }
])(
  "compares a read that is still out on coming back from Match: the last act $act",
  Effect.fnUntraced(function* ({ before, asks }): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    if (before) yield* page.decided(2)
    yield* page.reading
    yield* Effect.scoped(page.reviewing)
    yield* settle
    if (!before) yield* page.decided(2)
    yield* page.reviewing
    expect(page.asked()).toBe(1)
    yield* page.land
    expect(page.asked()).toBe(asks)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
    expect(page.asked()).toBe(asks)
  })
)

it.effect.each([
  { watch: "opens anew", drawnBefore: false },
  { watch: "is held and says nothing", drawnBefore: true }
])(
  "asks once over the answer Match read, where no act was ever made and the watch $watch",
  Effect.fnUntraced(function* ({ drawnBefore }): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.reading
    // The follower of matches stands from one step to the other: it has said its matching already.
    yield* page.matching
    if (drawnBefore) yield* Effect.scoped(page.reviewing)
    yield* page.land
    yield* settle
    expect(page.asked()).toBe(1)
    yield* page.reviewing
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "lets a read land that left before a colleague's acts, and is then asked for once more",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    const viewed = page.viewed()
    yield* page.decided(2)
    yield* page.decided(3)
    // The import's own view names no act, so it is read again at each.
    expect([page.asked(), page.viewed()]).toEqual([1, viewed + 2])
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(0), waiting: true })
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(2), waiting: false })
    // An act heard while nothing is out asks at once.
    yield* page.decided(4)
    expect(page.asked()).toBe(3)
  })
)

it.effect(
  "asks again when a group act's rows arrive while a read that has none of them is out",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* Ref.set(page.rowsOnTheWay, true)
    yield* page.decided(2)
    expect(page.asked()).toBe(2)
    yield* Ref.set(page.rowsOnTheWay, false)
    yield* page.rowsArrive
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(0), waiting: true })
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
    expect(page.asked()).toBe(3)
  })
)

it.effect(
  "compares the answer that landed, not a newer one a screen gave while it was out",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    const review = importReviewOf(importId)
    yield* page.drawn
    yield* page.land
    page.registry.refresh(review)
    yield* settle
    yield* page.decided(2)
    const held = yield* Effect.fromOption(review.peek(page.registry)).pipe(Effect.orDie)
    page.registry.set(review, Struct.assign(held, { place: DraftPlace.make({ change: 1, standing: "Open" }) }))
    yield* settle
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(page.asked()).toBe(3)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
  })
)

it.effect(
  "asks once over an answer the page held before it was drawn again, whatever that answer has reached",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.decided(2)
    yield* page.drawn.pipe(Effect.andThen(page.land), Effect.scoped)
    expect(page.asked()).toBe(1)
    yield* settle
    yield* page.drawn
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: true })
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "asks once more after a read that failed while an act waited, and leaves the next failure alone",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* Ref.set(page.refusing, true)
    yield* page.decided(2)
    yield* page.land
    expect(page.asked()).toBe(2)
    yield* page.land
    yield* settle
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "is always asked for when what changed has no number: a stored item, or a refused confirm",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    askImportAgain({ registry: page.registry, id: importId })
    yield* settle
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "is asked for once for a decision made here: the read its save brings, though the page hears the act as well",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    expect(page.asked()).toBe(2)
    yield* page.land
    yield* page.rowsArrive
    expect([shown(page.registry), page.unsaved()]).toEqual([{ change: O.some(1), waiting: false }, 0])
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "is asked for once more when a colleague decides after the read of a save here has left",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    yield* page.decided(3)
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(page.asked()).toBe(3)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(2), waiting: false })
    expect(page.asked()).toBe(3)
  })
)

it.effect(
  "is asked for again after a save where a request from before it is still out",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    page.registry.refresh(importReviewOf(importId))
    yield* settle
    yield* page.pressed(2)
    expect(page.asked()).toBe(3)
    yield* page.landLast
    expect(page.asked()).toBe(4)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
  })
)

it.effect(
  "is asked for again when a save is refused",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* Ref.set(page.demoted, true)
    yield* page.pressed(2)
    expect([page.asked(), page.unsaved()]).toEqual([2, 1])
  })
)

it.effect(
  "is asked for again where a save's own read lands over a newer one that left after it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    yield* page.decided(3)
    page.registry.refresh(importReviewOf(importId))
    yield* settle
    yield* page.landLast
    expect(shown(page.registry)).toEqual({ change: O.some(2), waiting: false })
    expect(page.asked()).toBe(3)
    yield* page.land
    expect(page.asked()).toBe(4)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(2), waiting: false })
    expect(page.asked()).toBe(4)
  })
)
