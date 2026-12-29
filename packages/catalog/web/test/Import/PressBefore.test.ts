/**
 * What a page loaded again just after a press on Import finds out of that press, and when it says so. The page asks
 * what became of the press by the id its tab kept. A press the server has no record of may still be recorded, so the
 * page goes on asking; it never sends a press.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { PressStanding } from "@inventory/catalog-contract/Import/values/PressStanding.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { followPressOf, keepPress, pressAnswered, pressBeforeOf } from "@inventory/catalog-web/Import/PressBefore.atoms"
import { pressKey } from "@inventory/catalog-web/Import/PressBefore.rules"
import { KeptPress } from "@inventory/catalog-web/Import/values/KeptPress.value"
import type { PressFound } from "@inventory/catalog-web/Import/values/PressFound.value"
import { settle, testTime } from "@inventory/client/TestWorld"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { importNo, registryOnTestClock, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"
import { installTabStorage } from "../support/tabStorage.ts"

const id = importNo(97)
const commandId = ConfirmId.make("3f0c9a52-6a0e-4b7e-9a51-0d1f6b1f7c11")
const actor = MemberRef.make({ organizationId: OrganizationId.make("org_prairie"), id: MemberId.make("mem_dana") })
const key = pressKey({ actor, id })
const unread = Effect.fail(StorageUnavailable.make({ during: "Read" }))

type Refusal = StorageUnavailable | ImportNotFound | NotSignedIn

type Server = {
  readonly press: MutableRef.MutableRef<Effect.Effect<PressStanding, Refusal>>
  readonly view: Deferred.Deferred<ImportView>
  readonly reads: MutableRef.MutableRef<Effect.Effect<ImportView, Refusal>>
  readonly asked: MutableRef.MutableRef<number>
  readonly viewed: MutableRef.MutableRef<number>
}

type Page = Server & {
  readonly registry: AtomRegistry.AtomRegistry
  readonly kept: () => string | null
  readonly found: () => O.Option<PressFound>
  /** The person opens another screen, and comes back to the import. */
  readonly leaves: () => void
  readonly returns: () => void
  /** The computer sleeps: the time of day goes on, and every timer stands still. */
  readonly sleeps: (time: Duration.Input) => void
}

/** The test's time, and a time of day that can run ahead of its timers. */
const sleepingTime = Effect.gen(function* () {
  const slept = MutableRef.make(0)
  const time = yield* testTime
  const clock = yield* Clock.Clock
  const millis = () => clock.currentTimeMillisUnsafe() + MutableRef.get(slept)
  const ahead: Clock.Clock = {
    currentTimeMillisUnsafe: millis,
    currentTimeMillis: Effect.sync(millis),
    currentTimeNanosUnsafe: () => clock.currentTimeNanosUnsafe(),
    currentTimeNanos: clock.currentTimeNanos,
    monotonicTimeNanosUnsafe: () => clock.monotonicTimeNanosUnsafe(),
    monotonicTimeNanos: clock.monotonicTimeNanos,
    sleep: (duration) => clock.sleep(duration)
  }
  return { slept, time: Layer.merge(time, Layer.succeed(Clock.Clock, ahead)) }
})

/** A press the tab kept, as it was made that long before the test's clock now. */
const madeAgo = (ago: Duration.Input) =>
  Effect.map(DateTime.now, (now) =>
    KeptPress.FromJson.encodeOption(KeptPress.make({ commandId, at: DateTime.subtractDuration(now, ago) }))
  )

/** A page loaded with what its tab kept from before; the import's first read does not answer until it is told to. */
const loadedWith = Effect.fnUntraced(function* (keeps: O.Option<string>): Effect.fn.Return<Page, never, Scope.Scope> {
  const { storage } = yield* installTabStorage()
  O.map(keeps, (text) => storage.setItem(key, text))
  const session = sessionStandIn(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
  const press = MutableRef.make<Effect.Effect<PressStanding, Refusal>>(Effect.succeed("NotReceived"))
  const view = yield* Deferred.make<ImportView>()
  const reads = view.pipe(Deferred.await, MutableRef.make<Effect.Effect<ImportView, Refusal>>)
  const asked = MutableRef.make(0)
  const viewed = MutableRef.make(0)
  const { slept, time } = yield* sleepingTime
  const registry = yield* registryOnTime({
    ...registryStart,
    time,
    endpoints: {
      imports: {
        get: () =>
          Effect.suspend(() => {
            MutableRef.update(viewed, Num.increment)
            return MutableRef.get(reads)
          }),
        press: ({ params }: { readonly params: { readonly commandId: ConfirmId } }) =>
          Effect.suspend(() => {
            if (params.commandId === commandId) MutableRef.update(asked, Num.increment)
            return MutableRef.get(press)
          })
      }
    },
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked)
  })
  const mounted = () => [registry.mount(followPressOf(id)), registry.mount(pressBeforeOf(id))]
  const screen = MutableRef.make(mounted())
  yield* settle
  return {
    registry,
    press,
    view,
    reads,
    asked,
    viewed,
    kept: () => storage.getItem(key),
    found: () => registry.get(pressBeforeOf(id)),
    leaves: () =>
      screen.pipe(
        MutableRef.get,
        A.forEach((unmount) => unmount())
      ),
    returns: () => MutableRef.set(screen, mounted()),
    sleeps: (time) => MutableRef.update(slept, Num.sum(Duration.toMillis(time)))
  }
})

/** A page loaded again two seconds after the press its tab kept. */
const loadedAgain = Effect.flatMap(madeAgo("2 seconds"), loadedWith)

/** The import's first read answers. */
const read = (of: { readonly page: Page; readonly answer: ImportView }) =>
  Deferred.succeed(of.page.view, of.answer).pipe(Effect.andThen(settle))
const gone = ImportNotFound.make({
  detail: ReviewFailure.cases.MissingImport.make({}),
  organizationId: OrganizationId.make("org_prairie")
})
const open = viewAt({ id, change: 1, result: O.none() })
const imported = viewAt({ id, change: 2, status: "Imported", result: O.none() })

describe("a press made before the page was loaded again", () => {
  it.effect(
    "is said not to be recorded only once its request is most likely over",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      expect(t.found()).toEqual(O.some("Checking"))
      yield* TestClock.adjust("33 seconds")
      expect(t.found()).toEqual(O.some("Checking"))
      yield* TestClock.adjust("6 seconds")
      expect(t.found()).toEqual(O.some("Lost"))
    })
  )

  it.effect(
    "is not said lost on an answer from before that, where the later ones do not come",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      MutableRef.set(t.press, unread)
      yield* TestClock.adjust("2 minutes")
      expect(t.found()).toEqual(O.some("Checking"))
    })
  )

  it.effect(
    "is said to have arrived while the import's first read waits, and nothing more once it is read imported",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      MutableRef.set(t.press, Effect.succeed("Sent"))
      yield* TestClock.adjust("2 seconds")
      expect(t.found()).toEqual(O.some("Arrived"))
      expect(t.kept()).not.toBeNull()
      yield* read({ page: t, answer: imported })
      expect([t.found(), t.kept()]).toEqual([O.none(), null])
      const asked = MutableRef.get(t.asked)
      yield* TestClock.adjust("2 minutes")
      expect(MutableRef.get(t.asked)).toBe(asked)
    })
  )

  it.effect(
    "is claimed neither way when it arrived and the import is still open long after",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      MutableRef.set(t.press, Effect.succeed("Sent"))
      yield* read({ page: t, answer: open })
      yield* TestClock.adjust("39 seconds")
      expect(t.found()).toEqual(O.some("Unknown"))
    })
  )

  it.effect(
    "reads the import again by itself when the press is found recorded over an import read before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      MutableRef.set(t.reads, Effect.succeed(imported))
      MutableRef.set(t.press, Effect.succeed("Recorded"))
      yield* TestClock.adjust("2 seconds")
      const status = O.map(importViewOf(id).peek(t.registry), (view) => view.status)
      expect([status, t.found()]).toEqual([O.some("Imported"), O.none()])
    })
  )

  it.effect(
    "is said nothing more of once the person presses again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* TestClock.adjust("39 seconds")
      const again = ConfirmId.make("8d1f0b1e-6c2a-4f0e-8b39-5f2f9c0b7a22")
      keepPress({ registry: t.registry, id, commandId: again })
      yield* settle
      const kept = O.flatMap(O.fromNullOr(t.kept()), KeptPress.FromJson.decodeOption)
      expect([t.found(), O.map(kept, (press) => press.commandId)]).toEqual([O.none(), O.some(again)])
    })
  )

  it.effect(
    "is found after all when the server records it long after it had no record of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      yield* TestClock.adjust("39 seconds")
      expect(t.found()).toEqual(O.some("Lost"))
      MutableRef.set(t.press, Effect.succeed("Sent"))
      yield* TestClock.adjust("30 seconds")
      expect(t.found()).toEqual(O.some("Arrived"))
      MutableRef.set(t.reads, Effect.succeed(imported))
      MutableRef.set(t.press, Effect.succeed("Recorded"))
      yield* TestClock.adjust("30 seconds")
      const status = O.map(importViewOf(id).peek(t.registry), (view) => view.status)
      expect([status, t.found()]).toEqual([O.some("Imported"), O.none()])
    })
  )

  it.effect(
    "is not told of again by the next page once it was said not to be recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const kept = yield* loadedAgain.pipe(
        Effect.tap((page) => read({ page, answer: open })),
        Effect.tap(() => TestClock.adjust("39 seconds")),
        Effect.map((page) => {
          expect(page.found()).toEqual(O.some("Lost"))
          return O.fromNullOr(page.kept())
        }),
        // The first page is gone when the next one is loaded.
        Effect.scoped
      )
      const next = yield* loadedWith(kept)
      yield* TestClock.adjust("2 minutes")
      expect([next.found(), MutableRef.get(next.asked)]).toEqual([O.none(), 0])
    })
  )

  it.effect(
    "is never said to be made just before when it was made an hour ago",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* TestClock.adjust("2 hours")
      const press = yield* madeAgo("1 hour")
      const t = yield* loadedWith(press)
      yield* read({ page: t, answer: open })
      expect(t.found()).toEqual(O.some("CheckingLater"))
      yield* TestClock.adjust("39 seconds")
      expect([t.found(), t.kept()]).toEqual([O.some("Lost"), null])
    })
  )

  it.effect(
    "is none where an older release kept the id alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedWith(O.some(commandId))
      yield* TestClock.adjust("39 seconds")
      expect([t.found(), MutableRef.get(t.asked)]).toEqual([O.none(), 0])
    })
  )

  it.effect(
    "is not said to be missing over an import that is not on screen yet, and is as soon as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* TestClock.adjust("2 minutes")
      expect(t.found()).toEqual(O.some("Checking"))
      yield* read({ page: t, answer: open })
      yield* TestClock.adjust("4 seconds")
      expect(t.found()).toEqual(O.some("Lost"))
    })
  )

  it.effect(
    "stays told of on the open import read before it was recorded, until a later read says it is open again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      const answers = yield* Deferred.make<ImportView>()
      MutableRef.set(t.reads, Deferred.await(answers))
      MutableRef.set(t.press, Effect.succeed("Recorded"))
      yield* TestClock.adjust("2 seconds")
      expect(t.found()).toEqual(O.some("Arrived"))
      yield* Deferred.succeed(answers, open)
      yield* settle
      expect([t.found(), t.kept()]).toEqual([O.none(), null])
    })
  )

  it.effect(
    "is asked about for ten minutes at most, every half minute once it was told of, and its line stays after",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      yield* TestClock.adjust("39 seconds")
      const told = MutableRef.get(t.asked)
      yield* TestClock.adjust("5 minutes")
      expect(MutableRef.get(t.asked)).toBe(told + 10)
      yield* TestClock.adjust("5 minutes")
      const asked = MutableRef.get(t.asked)
      expect(asked).toBeLessThanOrEqual(told + 20)
      yield* TestClock.adjust("1 hour")
      expect([MutableRef.get(t.asked), t.found()]).toEqual([asked, O.some("Lost")])
      // Recorded after the asking stopped: an ordinary read of the import finds it closed.
      MutableRef.set(t.reads, Effect.succeed(imported))
      importViewOf(id).askAgain(t.registry, O.none())
      yield* settle
      expect(t.found()).toEqual(O.none())
    })
  )

  it.effect(
    "is asked about every half minute once the import's read failed, and often while that read is still out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* TestClock.adjust("40 seconds")
      const out = MutableRef.get(t.asked)
      yield* TestClock.adjust("20 seconds")
      expect(MutableRef.get(t.asked)).toBe(out + 10)
      yield* read({ page: t, answer: open })
      MutableRef.set(t.reads, unread)
      importViewOf(id).askAgain(t.registry, O.none())
      yield* settle
      yield* TestClock.adjust("2 seconds")
      const failed = MutableRef.get(t.asked)
      yield* TestClock.adjust("2 minutes")
      expect(MutableRef.get(t.asked)).toBe(failed + 4)
    })
  )

  it.effect(
    "is asked about every half minute from the first failure of the import's read, just after the page was loaded too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      MutableRef.set(t.reads, unread)
      importViewOf(id).askAgain(t.registry, O.none())
      yield* settle
      yield* TestClock.adjust("2 seconds")
      const failed = MutableRef.get(t.asked)
      yield* TestClock.adjust("28 seconds")
      expect(MutableRef.get(t.asked)).toBe(failed)
      yield* TestClock.adjust("2 seconds")
      expect(MutableRef.get(t.asked)).toBe(failed + 1)
    })
  )

  it.effect(
    "has the import read again once for each new answer, not at every question",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      MutableRef.set(t.reads, Effect.succeed(open))
      const viewed = MutableRef.get(t.viewed)
      MutableRef.set(t.press, Effect.succeed("Sent"))
      yield* TestClock.adjust("5 minutes")
      expect([MutableRef.get(t.viewed), t.found()]).toEqual([viewed + 1, O.some("Unknown")])
      MutableRef.set(t.press, Effect.succeed("Recorded"))
      yield* TestClock.adjust("30 seconds")
      expect([MutableRef.get(t.viewed), t.found()]).toEqual([viewed + 2, O.none()])
    })
  )

  it.effect(
    "stays unknown while the import is being read again, and is not told of again by the next page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const kept = yield* loadedAgain.pipe(
        Effect.tap(
          Effect.fnUntraced(function* (page): Effect.fn.Return<void, never, Scope.Scope> {
            MutableRef.set(page.press, Effect.succeed("Sent"))
            yield* read({ page, answer: open })
            yield* TestClock.adjust("39 seconds")
            expect(page.found()).toEqual(O.some("Unknown"))
            MutableRef.set(page.reads, Effect.never)
            importViewOf(id).askAgain(page.registry, O.none())
            yield* TestClock.adjust("1 minute")
            expect(page.found()).toEqual(O.some("Unknown"))
          })
        ),
        Effect.map((page) => O.fromNullOr(page.kept())),
        Effect.scoped
      )
      const next = yield* loadedWith(kept)
      yield* TestClock.adjust("2 minutes")
      expect([next.found(), MutableRef.get(next.asked)]).toEqual([O.none(), 0])
    })
  )

  it.effect(
    "is not said to have left the import open where a read made for it finds it imported",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      const answers = yield* Deferred.make<ImportView>()
      MutableRef.set(t.reads, Deferred.await(answers))
      yield* TestClock.adjust("1 minute")
      expect(t.found()).toEqual(O.some("Checking"))
      yield* Deferred.succeed(answers, imported)
      yield* settle
      const status = O.map(importViewOf(id).peek(t.registry), (view) => view.status)
      expect([status, t.found()]).toEqual([O.some("Imported"), O.none()])
    })
  )

  it.effect.each([
    { met: "the server answers nothing", press: unread, answer: O.some(open) },
    { met: "every question stays out", press: Effect.never, answer: O.some(open) },
    {
      met: "the import is never read",
      press: Effect.succeed<PressStanding>("NotReceived"),
      answer: O.none<ImportView>()
    },
    {
      met: "it arrived and the import is never read",
      press: Effect.succeed<PressStanding>("Sent"),
      answer: O.none<ImportView>()
    }
  ])(
    "is not said to be checked once the asking is over, where $met",
    Effect.fnUntraced(function* ({ press, answer }): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      MutableRef.set(t.press, press)
      yield* TestClock.adjust("2 seconds")
      yield* O.match(answer, { onNone: () => Effect.void, onSome: (answer) => read({ page: t, answer }) })
      yield* TestClock.adjust("11 minutes")
      const asked = MutableRef.get(t.asked)
      yield* TestClock.adjust("1 hour")
      expect([t.found(), MutableRef.get(t.asked)]).toEqual([O.some("NotFoundOut"), asked])
      // The next page asks again, as the line says.
      expect(t.kept()).not.toBeNull()
    })
  )

  it.effect(
    "is claimed neither way once the asking is over, where the import was read open after the last answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      MutableRef.set(t.press, Effect.succeed("Sent"))
      yield* TestClock.adjust("2 seconds")
      MutableRef.set(t.press, unread)
      yield* TestClock.adjust("9 minutes")
      expect(t.found()).toEqual(O.some("Arrived"))
      yield* read({ page: t, answer: open })
      yield* TestClock.adjust("2 minutes")
      expect([t.found(), t.kept()]).toEqual([O.some("Unknown"), null])
    })
  )

  it.effect.each([
    { answers: "NotReceived" as const, said: "Lost" as const },
    { answers: "Sent" as const, said: "Unknown" as const }
  ])(
    "is asked about for ten more minutes when the person comes back to the import, and $answers is told as $said",
    Effect.fnUntraced(function* ({ answers, said }): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      MutableRef.set(t.reads, Effect.succeed(open))
      t.leaves()
      yield* TestClock.adjust("11 minutes")
      const left = MutableRef.get(t.asked)
      yield* TestClock.adjust("1 minute")
      expect(MutableRef.get(t.asked)).toBe(left)
      MutableRef.set(t.press, Effect.succeed(answers))
      t.returns()
      yield* settle
      yield* TestClock.adjust("1 minute")
      expect(t.found()).toEqual(O.some(said))
      yield* TestClock.adjust("10 minutes")
      const asked = MutableRef.get(t.asked)
      yield* TestClock.adjust("1 hour")
      expect(MutableRef.get(t.asked)).toBe(asked)
    })
  )

  it.effect(
    "is being checked again when the person comes back to an import whose asking found nothing out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      MutableRef.set(t.press, unread)
      yield* TestClock.adjust("11 minutes")
      expect(t.found()).toEqual(O.some("NotFoundOut"))
      t.leaves()
      yield* TestClock.adjust("1 minute")
      t.returns()
      yield* settle
      expect(t.found()).toEqual(O.some("CheckingLater"))
    })
  )

  it.effect(
    "is asked about again after the computer slept past the ten minutes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      yield* read({ page: t, answer: open })
      MutableRef.set(t.reads, Effect.succeed(open))
      yield* TestClock.adjust("10 seconds")
      const asked = MutableRef.get(t.asked)
      t.sleeps("8 hours")
      yield* TestClock.adjust("1 minute")
      expect(MutableRef.get(t.asked)).toBeGreaterThan(asked)
      expect(t.found()).toEqual(O.some("Lost"))
      yield* TestClock.adjust("10 minutes")
      const last = MutableRef.get(t.asked)
      yield* TestClock.adjust("1 hour")
      expect(MutableRef.get(t.asked)).toBe(last)
    })
  )

  it.effect.each([
    { met: "the import is gone", refusal: gone, forgets: true },
    {
      met: "nobody is signed in",
      refusal: NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }),
      forgets: false
    }
  ])(
    "is asked about no more when $met",
    Effect.fnUntraced(function* ({ refusal, forgets }): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain
      MutableRef.set(t.press, Effect.fail(refusal))
      yield* TestClock.adjust("2 seconds")
      const asked = MutableRef.get(t.asked)
      yield* TestClock.adjust("2 minutes")
      expect([t.found(), O.isNone(O.fromNullOr(t.kept())), MutableRef.get(t.asked)]).toEqual([O.none(), forgets, asked])
    })
  )

  it.effect(
    "is let go of for the member it was made for, whoever is signed in when its answer comes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { storage } = yield* installTabStorage()
      const there = { organization: "org_northline", id: "mem_dana_northline", account: "mem_dana" }
      const theirs = pressKey({
        actor: MemberRef.make({ organizationId: OrganizationId.make(there.organization), id: MemberId.make(there.id) }),
        id
      })
      const other = yield* madeAgo("2 seconds")
      O.map(other, (text) => storage.setItem(theirs, text))
      const session = sessionStandIn(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: { imports: { get: () => Effect.never, press: () => Effect.succeed<PressStanding>("NotReceived") } },
        signedIn: O.some(session.signedIn),
        asked: O.some(session.asked)
      })
      registry.mount(followPressOf(id))
      registry.mount(pressBeforeOf(id))
      yield* settle
      const pressed = keepPress({ registry, id, commandId })
      expect(storage.getItem(key)).not.toBeNull()
      session.choose(there.organization)
      registry.refresh(session.signedIn)
      yield* settle
      yield* session.answer(memberOf(there))
      yield* settle
      expect(registry.get(pressBeforeOf(id))).toEqual(O.some("Checking"))
      pressAnswered({ registry, key: pressed })
      expect([storage.getItem(key), O.fromNullOr(storage.getItem(theirs))]).toEqual([null, other])
      expect(registry.get(pressBeforeOf(id))).toEqual(O.some("Checking"))
    })
  )
})
