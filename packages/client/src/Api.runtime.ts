/**
 * The browser's seam to the API as atoms, with no contract in it. One runtime for every web package: the app gives it
 * its layer once, at the root (`provideApi`), and each package makes its query and write atoms against the client tag it
 * declares (`makeApiAtoms`), so a screen reads `useAtomValue(people)` and never runs an Effect itself. The rules this
 * file protects: a failure stays typed (a refusal is the endpoint's own error, never a defect); a read is asked again
 * once, and a write twice, only for a failure that may pass, never for a refusal; an answer equal to the one held keeps
 * the object held, so nothing derived from it is rebuilt; a read belongs to the member who asked, so another member or
 * another organization starts from nothing instead of seeing the last one's answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as Reactivity from "effect/reactivity/Reactivity"

import { pageRuntime } from "@beep/browser/PageRuntime"
import * as Utf8 from "@beep/text/Utf8"

import { Invariant } from "@inventory/kernel/Invariant"
import type { MemberKey } from "@inventory/kernel/Member"
import { sameMemberKey } from "@inventory/kernel/Member"

import { registryOf } from "./Api.atoms.ts"
import { keepWhenEqual, onceEnded } from "./Api.rules.ts"
import { writeRetry } from "./Call.runtime.ts"
import { Keeping } from "./Keeping.schema.ts"
import { memberKey } from "./Member.atoms.ts"
import type { NotSentElsewhere } from "./Member.runtime.ts"
import { asPressed } from "./Member.runtime.ts"
import { Out } from "./Out.schema.ts"
import { isTransient } from "./SayError.rules.ts"

/**
 * How long an answer nobody is looking at is kept. A screen opened again within it shows that answer at once, marked
 * waiting, and asks again behind it; after it, the screen starts from
 * its skeleton. Five minutes. A sign-out lets every one go at once (`forgetReads`).
 *
 * @category constants
 */
export const keepUnwatched = Duration.minutes(5)

/**
 * The app's one runtime, for the screens of every web package. Its layer is the app's to give (`provideApi`); until it
 * does, every API atom fails with a defect naming the omission, which no screen should ever show.
 *
 * @category constants
 */
export const apiRuntime: Atom.AtomRuntime<unknown> = Effect.die(
  Invariant.make({ message: "The app did not provide the API's layer to the atom registry (provideApi)." })
).pipe(Layer.effectContext, Atom.runtime)

/**
 * The initial value that gives the runtime its layer, for `RegistryProvider`'s `initialValues` (or a test's registry).
 * The app passes the layer that provides the client tag of every web package it mounts; that is its promise, as with
 * the tag each package declares, and it is not checked here.
 *
 * @category constructors
 */
export const provideApi = <R>(layer: Layer.Layer<R>): readonly [Atom.Atom<unknown>, unknown] =>
  // The runtime holds the layer as one that provides anything: what it provides is the app's promise (above).
  [apiRuntime.layer, layer]

/**
 * The tab's one record of what changed: a write names its keys here and every read that shows one of them asks again.
 * One instance for the tab, not one per registry, so code that is not an atom (an upload when it lands, a confirm or a
 * take-back once the server has answered) can say what it changed with `invalidate`.
 */
const reactivity: Reactivity.Reactivity = pageRuntime().runSync(Reactivity.make)

/**
 * Says that what `keys` name has changed: every read registered under one of them asks again.
 *
 * @category programs
 */
export const invalidate = (keys: Reactivity.KeysInput): void => reactivity.invalidateUnsafe(keys)

/**
 * Runs `act` each time one of `keys` is said to have changed, until the function it gives back is called.
 *
 * **When to use**
 *
 * Use when code decides by itself when to ask a read again (`Query.quiet`), so a change only marks the answer old. A
 * read that asks again at every change names its keys in `reactivityKeys` instead.
 *
 * **Example** (Hearing a change until nobody listens)
 *
 * ```ts
 * import { invalidate, whenChanged } from "@inventory/client/Api.runtime"
 *
 * const heard: Array<string> = []
 * const stop = whenChanged({ keys: ["stock"], act: () => { heard.push("stock changed") } })
 * invalidate(["stock"])
 * stop()
 * invalidate(["stock"])
 * heard // => ["stock changed"]
 * ```
 *
 * @category programs
 */
export const whenChanged = (input: { readonly keys: Reactivity.KeysInput; readonly act: () => void }): (() => void) =>
  reactivity.registerUnsafe(input.keys, input.act)

/** A read that asks again whenever one of `keys` is invalidated (Effect's `withReactivity`, on the tab's instance). */
const followKeys: {
  (keys: Reactivity.KeysInput): <A>(self: Atom.Atom<A>) => Atom.Atom<A>
  <A>(self: Atom.Atom<A>, keys: Reactivity.KeysInput): Atom.Atom<A>
} = dual(2, <A>(self: Atom.Atom<A>, keys: Reactivity.KeysInput): Atom.Atom<A> =>
  Atom.transform(
    self,
    (get) => {
      get.addFinalizer(reactivity.registerUnsafe(keys, () => get.refresh(self)))
      get.subscribe(self, (value) => get.setSelf(value))
      return get.once(self)
    },
    { initialValueTarget: self }
  )
)

/** A read is asked again once for a failure that may pass (the network, a server error), never for a refusal. */
const readRetry = { times: 1, while: isTransient } as const

const heldSuccess = <A, E>(previous: O.Option<AsyncResult.AsyncResult<A, E>>): O.Option<A> =>
  O.flatMap(previous, AsyncResult.value)

/** An answer a screen gave a read, and when: one given a while before it is first shown is asked again behind it. */
interface Given<A> {
  readonly answer: A
  readonly at: DateTime.Utc
}

/**
 * What a read knows beside its request: the answer a screen gave it since the request last answered, and how many
 * times something newer than a request that is out was learned (an answer given, a write the server took). A request
 * that lands after `newer` went up may bring an older answer than the tab has seen, so the server is asked once more.
 * `failedOver` is the given answer a failed request let go of: newer than the request's own last answer, so it is the
 * one the failure still shows behind it, until a request answers or a screen gives another.
 */
interface Beside<A> {
  readonly newer: number
  readonly given: O.Option<Given<A>>
  readonly failedOver: O.Option<Given<A>>
}

/** A given answer as a read's result, with the time it was given. */
const givenResult: {
  (waiting: boolean): <A>(given: Given<A>) => AsyncResult.Success<A>
  <A>(given: Given<A>, waiting: boolean): AsyncResult.Success<A>
} = dual(2, <A>(given: Given<A>, waiting: boolean): AsyncResult.Success<A> =>
  AsyncResult.success(given.answer, { waiting, timestamp: DateTime.toEpochMillis(given.at) })
)

/** A failed request with the answer it let go of behind it, where there is one, instead of its own older answer. */
const failureOver: {
  <A>(failedOver: O.Option<Given<A>>): <E>(failure: AsyncResult.Failure<A, E>) => AsyncResult.Failure<A, E>
  <A, E>(failure: AsyncResult.Failure<A, E>, failedOver: O.Option<Given<A>>): AsyncResult.Failure<A, E>
} = dual(2, <A, E>(failure: AsyncResult.Failure<A, E>, failedOver: O.Option<Given<A>>): AsyncResult.Failure<A, E> =>
  O.match(failedOver, {
    onNone: () => failure,
    onSome: (given) =>
      AsyncResult.failure(failure.cause, {
        previousSuccess: O.some(givenResult(given, false)),
        waiting: failure.waiting
      })
  })
)

/**
 * How old an answer may be and still count as the server's word: under a second. A read answered before its first
 * look would otherwise be asked twice; anything older is shown at once and asked again behind it.
 */
const freshEnough = Duration.seconds(1)

/**
 * What the API's runtime holds in `registry`, its clock among them: what an Effect started outside an atom runs with,
 * so it keeps the time the atoms keep (a test's clock, when a test gives the runtime one). Such an Effect runs on the
 * page's runtime (its loggers, tracer and defect reporter) with these given to it. Read only once the runtime
 * is there, so nothing here starts building it; until then, Effect's defaults, the wall clock among them.
 */
const servicesIn = (registry: AtomRegistry.AtomRegistry): Context.Context<never> =>
  registry.getNodes().has(apiRuntime) ? AsyncResult.getOrElse(registry.get(apiRuntime), Context.empty) : Context.empty()

/**
 * The time now on the clock of the API's runtime in `registry`: the clock a read stamps its request with. A time taken
 * outside an atom that is compared with a request's (when the server answered a write, `askAgain`'s `since`) is taken
 * here, so the two are read from the same clock.
 *
 * @category getters
 */
export const apiNow = (registry: AtomRegistry.AtomRegistry): DateTime.Utc =>
  pageRuntime().runSync(DateTime.now.pipe(Effect.provideContext(servicesIn(registry))))

/**
 * After everything that is running now: a write to an atom is never made from inside another atom's read. One turn of
 * the scheduler, on the API's runtime; it reads no clock (a sleep of zero on the wall clock is that same turn, and on a
 * test's clock no turn at all).
 *
 * @category programs
 */
export const later: {
  /**
   * Data-last. Scheduling a prepared update on a registry.
   *
   * **Example** (Scheduling a prepared update on a registry)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { later } from "@inventory/client/Api.runtime"
   *
   * const registry = AtomRegistry.make()
   * const turns: Array<string> = []
   *
   * const finished = Effect.callback<void>((resume) => {
   *   const record = () => { turns.push("later"); resume(Effect.void) }
   *   later(record)(registry)
   *   turns.push("now")
   * })
   * await Effect.runPromise(finished)
   * registry.dispose()
   * turns // => ["now", "later"]
   * ```
   */
  (act: () => void): (registry: AtomRegistry.AtomRegistry) => void
  /**
   * Data-first. Finishing the current turn before updating a screen.
   *
   * **Example** (Finishing the current turn before updating a screen)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
   * import { later } from "@inventory/client/Api.runtime"
   *
   * const registry = AtomRegistry.make()
   * const turns: Array<string> = []
   *
   * const finished = Effect.callback<void>((resume) => {
   *   const record = () => { turns.push("later"); resume(Effect.void) }
   *   later(registry, record)
   *   turns.push("now")
   * })
   * await Effect.runPromise(finished)
   * registry.dispose()
   * turns // => ["now", "later"]
   * ```
   */
  (registry: AtomRegistry.AtomRegistry, act: () => void): void
} = dual(2, (registry: AtomRegistry.AtomRegistry, act: () => void): void => {
  pageRuntime().runFork(
    Effect.yieldNow.pipe(Effect.andThen(Effect.sync(act)), Effect.provideContext(servicesIn(registry)))
  )
})

/**
 * A press of a write button that has a follow-up of its own (a toast, opening the review, a filter): sets `write` to
 * `value` at once, in the same click, then hands `ended` how the write's next answer ended, on the page's runtime. It
 * is atom-react's `useAtomSet(write, { mode: "promiseExit" })` with the Promise left out: the same set, then the same
 * wait (`AtomRegistry.getResult`, waiting suspended), whose subscription keeps the write alive until it has answered,
 * so the request outlives the screen. Two quick presses of one write may both read the same run's answer, as they did.
 *
 * @category programs
 */
export const press = <Arg, A, E>(pressed: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly write: Atom.AtomResultFn<Arg, A, E>
  readonly value: Arg
  readonly ended: (exit: Exit.Exit<A, E>) => void
}): void => {
  pressed.registry.set(pressed.write, pressed.value)
  pageRuntime().runFork(
    AtomRegistry.getResult(pressed.registry, pressed.write, { suspendOnWaiting: true }).pipe(onceEnded(pressed.ended))
  )
}

/** How the browser is asked to send a write that must outlive the page: it keeps the request when the page is left. */
const keptPastThePage = { keepalive: true } as const

/**
 * A pressed write that reaches the server even when the page is left before it answers. `press` keeps a write alive
 * when the screen goes, but a page that is left whole (reloaded, an address typed, the tab closed) has its requests
 * aborted by the browser, and a server that loses the request writes nothing: the person pressed and nothing happened,
 * with no word. Sent with `keepalive`, the browser finishes the request after the page has gone. Such a request may
 * carry 64 KiB at most, so this is for a press, never an upload.
 *
 * @category combinators
 */
export const outlivesThePage = <A, E, R>(
  write: Effect.Effect<A, E, R>
): Effect.Effect<A, E, Exclude<R, FetchHttpClient.RequestInit>> =>
  Effect.provideService(write, FetchHttpClient.RequestInit, keptPastThePage)

/**
 * The most a body kept past the page may weigh, in bytes. The browser allows 64 KiB for all of a page's kept requests
 * in flight together and refuses one over it outright, so half is used, and the rest left for another press still out.
 */
const keptBodyLimit = ByteSize.kibibytes(32)

/**
 * Whether a write's body, as the JSON text that goes on the wire, is small enough to send with `outlivesThePage`. A write whose body
 * grows with the file (a confirm carrying decisions not saved yet) is kept only while it is this small; a larger one is
 * sent as before, since the browser would refuse it kept.
 *
 * @category predicates
 */
export const fitsPastThePage = (wire: string): boolean => ByteSize.isLessThanOrEqualTo(Utf8.size(wire), keptBodyLimit)

/**
 * One member's read: the request (`asked`), what a screen gave it (`beside`), the two as one answer (`held`, which is
 * what is kept) and what a screen reads (`read`). An answer a screen gives is shown at once and never ends a request
 * that is out: that request lands, and the server is asked once more because the given answer may be the newer one.
 * A given answer is let go when a request answers after it; one given to a read nobody opens stays until the read is
 * let go or the person signs out.
 */
interface PerMember<A, E> {
  readonly asked: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  readonly beside: Atom.Writable<Beside<A>>
  readonly out: Atom.Writable<O.Option<Out>>
  readonly held: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  readonly read: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  /** The registries that hold `held` now: the read is forgotten only once none does. */
  readonly holders: MutableRef.MutableRef<number>
}

/** A hold on a read nobody looks at, and how to let it go before its time. */
interface Keep {
  readonly letGo: () => void
}

const cancelHold =
  (kept: MutableHashMap.MutableHashMap<O.Option<MemberKey>, Keep>) =>
  (member: O.Option<MemberKey>): void => {
    const current = MutableHashMap.get(kept, member)
    if (O.isNone(current)) return
    MutableHashMap.remove(kept, member)
    current.value.letGo()
  }

/**
 * Holds `held` in `registry` for `keepUnwatched`, then lets it go and calls `done`. Letting go early stops the timer.
 * Once nothing holds a read, the registry lets it go after its own idle time (400 ms in the app).
 */
const keepFor: {
  (held: Atom.Atom<unknown>, keeping: Keeping, done: () => void): (registry: AtomRegistry.AtomRegistry) => Keep
  (registry: AtomRegistry.AtomRegistry, held: Atom.Atom<unknown>, keeping: Keeping, done: () => void): Keep
} = dual(
  4,
  (registry: AtomRegistry.AtomRegistry, held: Atom.Atom<unknown>, keeping: Keeping, done: () => void): Keep => {
    const release = registry.mount(held)
    let active = true
    const letGo = (): void => {
      if (!active) return
      active = false
      timer.interruptUnsafe()
      releaseOwner()
      release()
    }
    // This atom lives only for the hold. Its finalizer also runs when the registry clears its nodes.
    const owner = Atom.readable((get): void => {
      get.addFinalizer(() => {
        if (!active) return
        letGo()
        done()
      })
    }).pipe(Atom.setIdleTTL(Duration.zero))
    // On the page's runtime with the API runtime's services, so the five minutes pass on its clock.
    const timer = pageRuntime().runFork(
      Effect.sleep(Keeping.match(keeping, { Page: () => Duration.infinity, Unwatched: () => keepUnwatched })).pipe(
        Effect.andThen(
          Effect.sync(() => {
            active = false
            releaseOwner()
            release()
            done()
          })
        ),
        Effect.provideContext(servicesIn(registry))
      )
    )
    const releaseOwner = registry.mount(owner)
    return { letGo }
  }
)

/** What a sign-out names, so each registry lets go of what it holds for the person (`givenHeld`). */
const everyRead: Reactivity.KeysInput = ["every read held, for anyone"]

/** A registry's hold on an answer given to a read nobody shows, and the read it holds. */
interface GivenHold {
  readonly beside: Atom.Atom<unknown>
  readonly release: () => void
}

/** Every query's held reads, so a sign-out can let them all go at once. */
const heldByQueries: Array<{
  readonly forget: () => void
  readonly members: () => ReadonlyArray<O.Option<MemberKey>>
}> = []

/**
 * Lets go of every read held for anyone, at once: on sign-out the previous person's rows leave memory, and
 * whoever signs in next starts from the skeleton. A switch of
 * organization does not call this: the person's queries for the organization they left are kept for `keepUnwatched`
 * (a live read is not: it is closed the moment the page's member changes, `makeHolds`).
 *
 * @category programs
 */
export const forgetReads = (): void => {
  invalidate(everyRead)
  for (const query of heldByQueries) query.forget()
}

/**
 * The members some read is held for, across every query: for the tests that hold `forgetReads` to its word.
 *
 * @category getters
 */
export const heldReadMembers = (): ReadonlyArray<O.Option<MemberKey>> =>
  A.flatMap(heldByQueries, (query) => query.members())

/**
 * How a live read of a model is held while nobody looks at it, by member.
 *
 * @category models
 */
export interface Holds {
  /**
   * The member's read is no longer looked at. While that member is the page's, `held` is kept in `registry` for
   * `keepUnwatched`, and the hold an earlier leave took is let go; once the page's member is another (or nobody),
   * nothing is held and the read lets go of what it made for the member. When the time runs out, the hold ends and
   * the read lets go of it too, so nothing is left of it for that member.
   */
  readonly left: {
    /**
     * Data-last. Releasing a former member when the registry is known.
     *
     * **Example** (Releasing a former member when the registry is known)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import * as Atom from "effect/reactivity/Atom"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { makeHolds, type Holds } from "@inventory/client/Api.runtime"
     * import { MemberKey } from "@inventory/kernel/Member"
     *
     * const registry = AtomRegistry.make()
     * const released: Array<O.Option<MemberKey>> = []
     * const previous = O.some(MemberKey.make("mem_dana/org_prairie"))
     * const holds: Holds = makeHolds({ members: () => [], forget: () => {}, leave: (member) => { released.push(member) } })
     * const held = Atom.make("draft")
     *
     * holds.left(previous, held)(registry)
     * registry.dispose()
     * released.includes(previous) // => true
     * ```
     */
    (member: O.Option<MemberKey>, held: Atom.Atom<unknown>): (registry: AtomRegistry.AtomRegistry) => void
    /**
     * Data-first. Releasing a signed-out member’s draft immediately.
     *
     * **Example** (Releasing a signed-out member’s draft immediately)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import * as Atom from "effect/reactivity/Atom"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { makeHolds, type Holds } from "@inventory/client/Api.runtime"
     * import { MemberKey } from "@inventory/kernel/Member"
     *
     * const registry = AtomRegistry.make()
     * const released: Array<O.Option<MemberKey>> = []
     * const previous = O.some(MemberKey.make("mem_dana/org_prairie"))
     * const holds: Holds = makeHolds({ members: () => [], forget: () => {}, leave: (member) => { released.push(member) } })
     * const held = Atom.make("draft")
     *
     * holds.left(registry, previous, held)
     * registry.dispose()
     * released.includes(previous) // => true
     * ```
     */
    (registry: AtomRegistry.AtomRegistry, member: O.Option<MemberKey>, held: Atom.Atom<unknown>): void
  }
  /**
   * The member's read is looked at again: the hold a leave took is let go, so its time runs only while nobody looks,
   * and a read on screen is never let go under it.
   */
  readonly looked: (member: O.Option<MemberKey>) => void
}

/**
 * The holds of a live read made outside `makeApiAtoms` (`watched`, `@inventory/client/Model.runtime`). Unlike a query's, a
 * member's read nobody looks at is kept for `keepUnwatched` only while that member is the page's: the moment the
 * page's member changes (another member, another organization, signed out) its hold ends and `leave` is called for
 * it, so no socket stays open for an account the page left. `leave` is called too when the time runs out.
 * `forgetReads` lets every one go at
 * once and calls `forget`, which lets go of what the read made for each member. `members` names the members it holds
 * a read for, for `heldReadMembers`.
 *
 * @category constructors
 */
export const makeHolds = (read: {
  readonly forget: () => void
  readonly leave: (member: O.Option<MemberKey>) => void
  readonly members: () => ReadonlyArray<O.Option<MemberKey>>
}): Holds => {
  const kept = MutableHashMap.empty<O.Option<MemberKey>, Keep>()
  const letGo = cancelHold(kept)
  heldByQueries.push({
    forget: () => {
      MutableHashMap.forEach(kept, (keep) => keep.letGo())
      MutableHashMap.clear(kept)
      read.forget()
    },
    members: read.members
  })
  return {
    left: dual(
      3,
      (registry: AtomRegistry.AtomRegistry, member: O.Option<MemberKey>, held: Atom.Atom<unknown>): void => {
        letGo(member)
        if (!sameMemberKey(registry.get(memberKey), member)) return read.leave(member)
        // Ends the hold the moment the page's member is another, and when its time is up.
        const stop = registry.subscribe(memberKey, (now) => {
          if (sameMemberKey(now, member)) return
          letGo(member)
          read.leave(member)
        })
        const keep = keepFor(registry, held, "Unwatched", () => {
          stop()
          MutableHashMap.remove(kept, member)
          read.leave(member)
        })
        MutableHashMap.set(kept, member, {
          letGo: () => {
            stop()
            keep.letGo()
          }
        })
      }
    ),
    looked: letGo
  }
}

/**
 * How a read behaves beyond its request.
 *
 * @category models
 */
export interface QueryOptions {
  /** What it shows, so a write that names one of these keys reads it again. */
  readonly reactivityKeys: O.Option<Reactivity.KeysInput>
  /**
   * "page": the answer never changes once given (a staged file's rows), so it is kept for the page's life and not
   * asked again on a return. Otherwise kept for `keepUnwatched` and asked again behind it on every return.
   */
  readonly keep: Keeping
}

/**
 * A read. Its value is the answer as an `AsyncResult`; setting it to an answer puts that answer in place without a
 * request (a staged file's view, a draft's new revision), until the read is asked again.
 *
 * @category models
 */
export interface Query<A, E> extends Atom.Writable<AsyncResult.AsyncResult<A, E>, A> {
  /**
   * Lets go of what this read holds for whoever is signed in: its answer, the hold that keeps it while nobody looks,
   * and an answer a screen gave it. For something that is gone on the server (a removed import): nothing of it stays
   * in the tab, and the next look asks the server. A screen that still shows the read asks at once, and learns what
   * the server says now.
   */
  readonly letGo: (registry: AtomRegistry.AtomRegistry) => void
  /**
   * The answer the tab holds for whoever is signed in, or none, without asking the server: looking at a read with the
   * registry starts a request when nothing is held. For code that puts an answer in place only if it is not older
   * than the one held.
   */
  readonly peek: (registry: AtomRegistry.AtomRegistry) => O.Option<A>
  /**
   * The same answer and the same request, for code that decides by itself when to ask: looking at it asks only when
   * nothing is held, and neither a return to it nor a changed key asks again. Refreshing it asks. A request that is out
   * is shared with every screen that shows the read, so whoever looks next waits for that one. Its answer is kept as
   * the read's is.
   */
  readonly quiet: Atom.Atom<AsyncResult.AsyncResult<A, E>>
  /**
   * Asks the server again without ending a request that is out, for an answer no older than `since` (when the server
   * answered a write the answer must include: a request that left after that answer was served after the write). With no request out it is asked now. A request that started after `since` is
   * the answer wanted: nothing is asked. An earlier one, or any one when no `since` is given, is left to land, and
   * the read is asked once more when it does.
   */
  readonly askAgain: {
    /**
     * Data-last. Preparing a refresh before any read is held.
     *
     * **Example** (Preparing a refresh before any read is held)
     *
     * ```ts
     * import * as Context from "effect/Context"
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { makeApiAtoms, type Query } from "@inventory/client/Api.runtime"
     *
     * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Api.runtime.6/Stock") {}
     * const api = makeApiAtoms(Stock)
     * const registry = AtomRegistry.make()
     * const stock: Query<number, never> = api.query((client) => Effect.succeed(client.count), {
     *   reactivityKeys: O.none(), keep: "Unwatched"
     * })
     *
     * stock.askAgain(O.none())(registry)
     * const empty = O.isNone(stock.peek(registry))
     * registry.dispose()
     * empty // => true
     * ```
     */
    (since: O.Option<DateTime.Utc>): (self: AtomRegistry.AtomRegistry) => void
    /**
     * Data-first. Leaving an unopened read empty on refresh.
     *
     * **Example** (Leaving an unopened read empty on refresh)
     *
     * ```ts
     * import * as Context from "effect/Context"
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { makeApiAtoms, type Query } from "@inventory/client/Api.runtime"
     *
     * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Api.runtime.7/Stock") {}
     * const api = makeApiAtoms(Stock)
     * const registry = AtomRegistry.make()
     * const stock: Query<number, never> = api.query((client) => Effect.succeed(client.count), {
     *   reactivityKeys: O.none(), keep: "Unwatched"
     * })
     *
     * stock.askAgain(registry, O.none())
     * const empty = O.isNone(stock.peek(registry))
     * registry.dispose()
     * empty // => true
     * ```
     */
    (self: AtomRegistry.AtomRegistry, since: O.Option<DateTime.Utc>): void
  }
}

/**
 * A write's atom made from what it sends (`self`) and the reads it asks again (`reactivityKeys`), in either order.
 *
 * @category models
 */
export interface ApiWrite<Client, Input> {
  (options: {
    readonly reactivityKeys: O.Option<Reactivity.KeysInput>
  }): <A, E>(
    self: (client: Client, input: Input) => Effect.Effect<A, E, AtomRegistry.AtomRegistry>
  ) => Atom.AtomResultFn<Input, A, E | NotSentElsewhere>
  <A, E>(
    self: (client: Client, input: Input) => Effect.Effect<A, E, AtomRegistry.AtomRegistry>,
    options: { readonly reactivityKeys: O.Option<Reactivity.KeysInput> }
  ): Atom.AtomResultFn<Input, A, E | NotSentElsewhere>
}

/**
 * The atoms one web package makes against its client.
 *
 * @category models
 */
export interface ApiAtoms<Id, Client> {
  /**
   * A read: its value is the answer as an `AsyncResult` with the endpoint's own failures. `reactivityKeys` names what
   * it shows, so a write that names one of them reads it again. A read whose arguments come from another atom reads
   * them with `get`: when they change it asks again and keeps the previous answer, marked waiting, until the new one
   * comes (the Items table's paging).
   */
  readonly query: {
    /**
     * Data-last. Sharing retention options across reads.
     *
     * **Example** (Sharing retention options across reads)
     *
     * ```ts
     * import * as Context from "effect/Context"
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { makeApiAtoms, type ApiAtoms } from "@inventory/client/Api.runtime"
     *
     * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Api.runtime.8/Stock") {}
     * const api: ApiAtoms<Stock, typeof Stock.Service> = makeApiAtoms(Stock)
     * const registry = AtomRegistry.make()
     * const options = { keep: "Unwatched", reactivityKeys: O.none() } as const
     *
     * const read = api.query(options)((stock) => Effect.succeed(stock.count))
     * registry.set(read, 4)
     * const count = read.peek(registry)
     * registry.dispose()
     * O.getOrNull(count) // => 4
     * ```
     */
    (options: QueryOptions): <A, E>(self: (client: Client, get: Atom.AtomContext) => Effect.Effect<A, E>) => Query<A, E>
    /**
     * Data-first. Seeding a read with a count the screen already knows.
     *
     * **Example** (Seeding a read with a count the screen already knows)
     *
     * ```ts
     * import * as Context from "effect/Context"
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { makeApiAtoms, type ApiAtoms } from "@inventory/client/Api.runtime"
     *
     * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Api.runtime.9/Stock") {}
     * const api: ApiAtoms<Stock, typeof Stock.Service> = makeApiAtoms(Stock)
     * const registry = AtomRegistry.make()
     * const options = { keep: "Unwatched", reactivityKeys: O.none() } as const
     *
     * const read = api.query((stock) => Effect.succeed(stock.count), options)
     * registry.set(read, 4)
     * const count = read.peek(registry)
     * registry.dispose()
     * O.getOrNull(count) // => 4
     * ```
     */
    <A, E>(self: (client: Client, get: Atom.AtomContext) => Effect.Effect<A, E>, options: QueryOptions): Query<A, E>
  }
  /**
   * A write, made by setting the atom to its input. Every press runs on its own (a second press does not interrupt
   * the first); when it succeeds the reads under `reactivityKeys` are asked again. The write may read and set atoms
   * through the registry it runs in (the form it came from closed once the server took it), with no Promise to wait on.
   */
  readonly write: <Input>() => ApiWrite<Client, Input>
  /**
   * One program against the API with the write retries, to run on `apiRuntime`: for a write built of several steps
   * (the optimistic write). It requires the client's tag, which the runtime provides.
   */
  readonly send: <A, E>(use: (client: Client) => Effect.Effect<A, E>) => Effect.Effect<A, E | NotSentElsewhere, Id>
  /**
   * One program against the API, sent once and never again: for a write that names nothing a retry could match (a
   * confirm, a take-back), where a second send after a lost answer would be refused as already done.
   */
  readonly ask: <A, E>(use: (client: Client) => Effect.Effect<A, E>) => Effect.Effect<A, E | NotSentElsewhere, Id>
}

/**
 * The query and write atoms for one client tag, run on `apiRuntime`. A web package calls it once, at module level,
 * with the tag the app's layer provides.
 *
 * @category constructors
 */
export const makeApiAtoms = <Id, Client>(tag: Context.Key<Id, Client>): ApiAtoms<Id, Client> => {
  const client = Effect.service(tag)
  const query: ApiAtoms<Id, Client>["query"] = dual(2, function <
    A,
    E
  >(self: (client: Client, get: Atom.AtomContext) => Effect.Effect<A, E>, options: QueryOptions): Query<A, E> {
    const keeping = options.keep
    // One read per member: when the person or the organization changes, the screen shows its skeleton, never the
    // previous organization's rows marked as waiting. Held with ordinary references, not `Atom.family`'s weak ones: a
    // collected one would be made anew on a return, empty (measured: after 35 s away).
    const reads = MutableHashMap.empty<O.Option<MemberKey>, PerMember<A, E>>()
    // An answer given to a read nobody shows is held in its registry, by member, until the read takes it, is let go, or
    // the person signs out. Each hold names the read it holds: a request of a read already let go that lands late lets
    // go of its own hold only, never the one of the read made since for the same member.
    const givenHeld: Atom.Writable<HashMap.HashMap<O.Option<MemberKey>, GivenHold>> = Atom.writable(
      (get): HashMap.HashMap<O.Option<MemberKey>, GivenHold> => {
        get.addFinalizer(
          reactivity.registerUnsafe(everyRead, () => {
            const held = get.registry.get(givenHeld)
            get.registry.set(givenHeld, HashMap.empty())
            HashMap.forEach(held, (hold) => hold.release())
          })
        )
        return HashMap.empty()
      },
      (ctx, held: HashMap.HashMap<O.Option<MemberKey>, GivenHold>) => ctx.setSelf(held)
    ).pipe(Atom.keepAlive)
    const letGiven: {
      (member: O.Option<MemberKey>, of: O.Option<Atom.Atom<unknown>>): (registry: AtomRegistry.AtomRegistry) => void
      (registry: AtomRegistry.AtomRegistry, member: O.Option<MemberKey>, of: O.Option<Atom.Atom<unknown>>): void
    } = dual(
      3,
      (registry: AtomRegistry.AtomRegistry, member: O.Option<MemberKey>, of: O.Option<Atom.Atom<unknown>>): void =>
        registry.get(givenHeld).pipe(
          HashMap.get(member),
          O.match({
            onNone: () => {},
            onSome: (hold) => {
              if (O.exists(of, (of) => hold.beside !== of)) return
              registry.update(givenHeld, HashMap.remove(member))
              hold.release()
            }
          })
        )
    )
    const make = (member: O.Option<MemberKey>): PerMember<A, E> => {
      const beside = Atom.make<Beside<A>>({ newer: 0, given: O.none(), failedOver: O.none() })
      const out = Atom.make<O.Option<Out>>(O.none()).pipe(Atom.setIdleTTL(Duration.zero))
      /** Lets `taken` go if it is still the answer given: a later one stays. */
      const takenUp: {
        (taken: Given<A>): (registry: AtomRegistry.AtomRegistry) => void
        (registry: AtomRegistry.AtomRegistry, taken: Given<A>): void
      } = dual(2, (registry: AtomRegistry.AtomRegistry, taken: Given<A>): void => {
        if (!registry.getNodes().has(beside)) return
        const now = registry.get(beside)
        if (O.exists(now.given, (given) => given === taken)) {
          registry.set(beside, { ...now, given: O.none() })
          letGiven(registry, member, O.some(beside))
        }
      })
      /**
       * A failed request lets the answer given by then go, and keeps it as the answer behind the failure, in one write.
       * One given since is newer than the failure, and stays.
       */
      const failedOver: {
        (failed: Given<A>): (registry: AtomRegistry.AtomRegistry) => void
        (registry: AtomRegistry.AtomRegistry, failed: Given<A>): void
      } = dual(2, (registry: AtomRegistry.AtomRegistry, failed: Given<A>): void => {
        if (!registry.getNodes().has(beside)) return
        const now = registry.get(beside)
        if (!O.exists(now.given, (given) => given === failed)) return
        registry.set(beside, { ...now, given: O.none(), failedOver: O.some(failed) })
        letGiven(registry, member, O.some(beside))
      })
      /** Asks once more, unless a request already left since: one that left after what was learned includes it. */
      const onceMore = (registry: AtomRegistry.AtomRegistry): void => {
        if (!registry.getNodes().has(out) || O.isNone(registry.get(out))) registry.refresh(asked)
      }
      const asked: Atom.Atom<AsyncResult.AsyncResult<A, E>> = apiRuntime.atom((get) => {
        const registry = get.registry
        // Looked at without following it: an answer given later must not start this read again.
        const start = get.once(beside)
        const first = O.isNone(get.self<AsyncResult.AsyncResult<A, E>>()) ? start.given : O.none()
        if (O.isSome(first)) {
          // A screen gave the answer before anything was asked: that answer, and no request. Given a while ago (an
          // upload that landed while the person was elsewhere), it is shown at once and asked again behind, as any
          // answer of that age is.
          const taken = first.value
          return Effect.map(DateTime.now, (now) => {
            const age = DateTime.distance(taken.at, now)
            later(registry, () => {
              takenUp(registry, taken)
              if (
                Keeping.is.Unwatched(keeping) &&
                Duration.isGreaterThan(age, freshEnough) &&
                registry.getNodes().has(asked)
              ) {
                onceMore(registry)
              }
            })
            return taken.answer
          })
        }
        get.mount(out)
        return Effect.flatMap(DateTime.now, (at) => {
          const mine = Out.make({ at })
          return Effect.sync(() => registry.set(out, O.some(mine))).pipe(
            Effect.andThen(Effect.flatMap(client, (c) => self(c, get)).pipe(Effect.retry(readRetry))),
            Effect.map((answer) => {
              // The same answer as the one on screen keeps the object on screen, whether the request or a screen
              // gave it.
              const shown = registry.get(beside).given.pipe(
                O.orElse(() => registry.get(beside).failedOver),
                O.map((given) => given.answer),
                O.orElse(() => heldSuccess(get.self<AsyncResult.AsyncResult<A, E>>()))
              )
              const landedAt = registry.get(beside)
              // Something newer was learned while it was out (an answer a screen gave, or a write this answer may not
              // include): if the read is kept while unwatched, it is asked once more and any answer the screen gave stays visible until the follow-up answer lands, so the
              // screen never steps back to what the server held when this request left.
              const again = Keeping.is.Unwatched(keeping) && landedAt.newer !== start.newer
              later(registry, () => {
                if (!registry.getNodes().has(asked)) return
                registry.update(beside, (now) => ({ ...now, failedOver: O.none() }))
                if (again) return onceMore(registry)
                // A page-kept read also lets go of an answer given while the request was out, in addition to the usual case: an answer given before it left is older than its answer, and is
                // let go. One given after it landed stays.
                O.map(landedAt.given, (given) => takenUp(registry, given))
              })
              return keepWhenEqual(shown, answer)
            }),
            Effect.onExit((exit) =>
              Effect.sync(() => {
                if (!registry.getNodes().has(out)) return
                if (O.exists(registry.get(out), (now) => now === mine)) registry.set(out, O.none())
                // The server said no (the import is gone, the role was taken away) or could not be reached: that is
                // what the screen shows, never an answer a screen gave, which would hide it: that one stays behind the
                // failure, as the last answer known. Ended to be asked again is not an answer, and changes nothing.
                if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
                  const given = registry.getNodes().has(beside) ? registry.get(beside).given : O.none()
                  later(registry, () => O.map(given, (failed) => failedOver(registry, failed)))
                }
              })
            )
          )
        })
      })
      // A stable parent of held, made once in each registry that holds it. Its finalizer runs when held is evicted
      // there, after that registry's idle grace period; the read is forgotten only when no other registry holds it, so
      // a registry that still shows it can look at it (`peek`) and ask it again (`askAgain`).
      const holders = MutableRef.make(0)
      const eviction = Atom.readable((get): void => {
        MutableRef.increment(holders)
        get.addFinalizer(() => {
          if (MutableRef.decrementAndGet(holders) > 0) return
          if (
            reads.pipe(
              MutableHashMap.get(member),
              O.exists((entry) => entry.held === held)
            )
          ) {
            MutableHashMap.remove(reads, member)
          }
        })
      }).pipe(Atom.setIdleTTL(Duration.zero))
      // What the screen shows: the answer a screen gave since the request last answered, else the request's. A given
      // answer carries the time it was given, so it grows stale as any answer does. A failure has the newest answer
      // known behind it, which may be one a screen gave. Asking again asks the request.
      const held: Atom.Atom<AsyncResult.AsyncResult<A, E>> = Atom.readable(
        (get) => {
          get(eviction)
          const result = get(asked)
          const { failedOver, given } = get(beside)
          return O.match(given, {
            onNone: () =>
              AsyncResult.match(result, {
                onInitial: identity,
                onFailure: failureOver(failedOver),
                onSuccess: identity
              }),
            onSome: (given) => givenResult(given, result.waiting)
          })
        },
        (refresh) => refresh(asked)
      )
      // Every return to a screen asks again behind the answer it shows: `held` outlives the screen by
      // `keepUnwatched` (kept below), this wrapper does not, so a screen that mounts it again starts a new look. An
      // answer under a second old counts as fresh, or a read answered before its first look would be asked twice. An
      // answer kept for the page is never asked again.
      const fresh = Keeping.match(keeping, {
        Page: () => held,
        Unwatched: () => Atom.swr(held, { staleTime: freshEnough })
      })
      return {
        asked,
        beside,
        out,
        held,
        holders,
        read: O.match(options.reactivityKeys, { onNone: () => fresh, onSome: (keys) => fresh.pipe(followKeys(keys)) })
      }
    }
    const forMember = (member: O.Option<MemberKey>): PerMember<A, E> =>
      reads.pipe(
        MutableHashMap.get(member),
        O.match({
          onSome: (read) => read,
          onNone: () => {
            const made = make(member)
            MutableHashMap.set(reads, member, made)
            return made
          }
        })
      )
    // The reads nobody looks at in each registry, by member, each kept by a hold this module has on it there for
    // the duration specified by the query's keeping mode: one registry's leave never lets go of another's hold. A sign-out lets go of every one.
    const keptIn = Atom.readable((get): MutableHashMap.MutableHashMap<O.Option<MemberKey>, Keep> => {
      const kept = MutableHashMap.empty<O.Option<MemberKey>, Keep>()
      get.addFinalizer(
        reactivity.registerUnsafe(everyRead, () => {
          MutableHashMap.forEach(kept, (keep) => keep.letGo())
          MutableHashMap.clear(kept)
        })
      )
      return kept
    }).pipe(Atom.keepAlive)
    const stopKeeping: {
      (member: O.Option<MemberKey>): (registry: AtomRegistry.AtomRegistry) => void
      (registry: AtomRegistry.AtomRegistry, member: O.Option<MemberKey>): void
    } = dual(2, (registry: AtomRegistry.AtomRegistry, member: O.Option<MemberKey>): void =>
      cancelHold(registry.get(keptIn))(member)
    )
    const startKeeping: {
      (member: O.Option<MemberKey>, entry: PerMember<A, E>): (registry: AtomRegistry.AtomRegistry) => void
      (registry: AtomRegistry.AtomRegistry, member: O.Option<MemberKey>, entry: PerMember<A, E>): void
    } = dual(3, (registry: AtomRegistry.AtomRegistry, member: O.Option<MemberKey>, entry: PerMember<A, E>): void => {
      stopKeeping(registry, member)
      const kept = registry.get(keptIn)
      MutableHashMap.set(
        kept,
        member,
        keepFor(registry, entry.held, keeping, () => {
          MutableHashMap.remove(kept, member)
          // A screen shows it (this hold was left by a quiet look beside it): what the screen shows stays.
          if (registry.getNodes().has(entry.read)) return
          // Kept as long as the read was, and no longer: an answer a screen gave it goes with it.
          if (registry.getNodes().has(entry.beside)) {
            registry.update(entry.beside, (now) => ({ ...now, given: O.none(), failedOver: O.none() }))
          }
          if (registry.getNodes().has(givenHeld)) letGiven(registry, member, O.some(entry.beside))
        })
      )
    })
    heldByQueries.push({
      // Each registry's holds were let go by the sign-out's `everyRead` (`keptIn`), before this runs.
      forget: () => MutableHashMap.clear(reads),
      members: () => reads.pipe(MutableHashMap.keys, A.fromIterable)
    })
    // The member it last read for, so a refresh of this atom (an optimistic write's, when the last one has answered)
    // reaches the read it shows. One registry holds it in the app; a test that makes several shares the key of nobody.
    let shown = O.none<MemberKey>()
    // Goes up when the read is let go (`letGo`): a screen that still shows it reads anew, from the server.
    const letGoes = Atom.make(0)
    /** One look at the member's read, as the screen reads it or quietly: held while looked at, kept a while after. */
    const look =
      (of: (entry: PerMember<A, E>) => Atom.Atom<AsyncResult.AsyncResult<A, E>>) =>
      (get: Atom.AtomContext): AsyncResult.AsyncResult<A, E> => {
        get(letGoes)
        const member = get(memberKey)
        shown = member
        const entry = forMember(member)
        const read = of(entry)
        // Shown again: the screen holds it now. When it is let go (the screen left, or another member), it is kept,
        // unless the read itself was let go meanwhile (what it showed is gone on the server): then nothing is.
        stopKeeping(get.registry, member)
        get.addFinalizer(() => {
          if (
            reads.pipe(
              MutableHashMap.get(member),
              O.exists((now) => now === entry)
            )
          ) {
            if (get.registry.getNodes().has(entry.held)) startKeeping(get.registry, member, entry)
            else if (MutableRef.get(entry.holders) === 0) MutableHashMap.remove(reads, member)
          }
        })
        get.subscribe(read, (value) => get.setSelf(value))
        return get.once(read)
      }
    const quiet = Atom.readable(
      look((entry) => entry.held),
      (refresh) => refresh(forMember(shown).held)
    )
    const atom = Atom.writable(
      look((entry) => entry.read),
      // An answer put in place for whoever is signed in now, whether or not a screen shows this read yet.
      (ctx, answer: A) => {
        const member = ctx.get(memberKey)
        const { beside } = forMember(member)
        const registry = ctx.get(registryOf)
        if (
          !registry.get(givenHeld).pipe(
            HashMap.get(member),
            O.exists((hold) => hold.beside === beside)
          )
        ) {
          letGiven(registry, member, O.none())
          const release = registry.mount(beside)
          const hold: GivenHold = { beside, release }
          registry.update(givenHeld, HashMap.set(member, hold))
        }
        ctx.set(beside, {
          newer: ctx.get(beside).newer + 1,
          given: O.some({ answer, at: apiNow(registry) }),
          failedOver: O.none()
        })
      },
      (refresh) => refresh(forMember(shown).read)
    )
    return Object.assign(atom, {
      quiet,
      letGo: (registry: AtomRegistry.AtomRegistry) => {
        const member = registry.get(memberKey)
        stopKeeping(registry, member)
        letGiven(registry, member, O.none())
        MutableHashMap.remove(reads, member)
        // A screen that still shows it is not left on an answer nothing refreshes: it asks the server now.
        registry.update(letGoes, (count) => count + 1)
      },
      peek: (registry: AtomRegistry.AtomRegistry): O.Option<A> =>
        reads.pipe(
          MutableHashMap.get(registry.get(memberKey)),
          O.flatMap((per) => {
            // Only what the registry already holds is looked at: looking at a read it does not hold would ask the server.
            const nodes = registry.getNodes()
            return O.orElse(
              nodes.has(per.beside) ? O.map(registry.get(per.beside).given, (given) => given.answer) : O.none(),
              () => (nodes.has(per.held) ? AsyncResult.value(registry.get(per.held)) : O.none())
            )
          })
        ),
      askAgain: dual<
        (since: O.Option<DateTime.Utc>) => (self: AtomRegistry.AtomRegistry) => void,
        (self: AtomRegistry.AtomRegistry, since: O.Option<DateTime.Utc>) => void
      >(2, (self: AtomRegistry.AtomRegistry, since: O.Option<DateTime.Utc>) => {
        reads.pipe(
          MutableHashMap.get(self.get(memberKey)),
          O.map((per) =>
            O.match(self.getNodes().has(per.out) ? self.get(per.out) : O.none(), {
              onNone: () => self.refresh(per.read),
              onSome: (request) => {
                if (O.exists(since, (since) => DateTime.isGreaterThan(request.at, since))) return
                if (self.getNodes().has(per.beside)) {
                  self.update(per.beside, (now) => ({ ...now, newer: now.newer + 1 }))
                }
              }
            })
          )
        )
      })
    })
  })
  // Each send of a write goes as the member who pressed it or not at all (`asPressed`), a retry too.
  function send<A, E, R = never>(
    use: (client: Client) => Effect.Effect<A, E, R>
  ): Effect.Effect<A, E | NotSentElsewhere, Id | R> {
    return Effect.flatMap(client, use).pipe(asPressed, Effect.retry(writeRetry))
  }
  const write = <Input>() =>
    dual<
      ApiWrite<Client, Input>,
      <A, E>(
        self: (client: Client, input: Input) => Effect.Effect<A, E, AtomRegistry.AtomRegistry>,
        options: { readonly reactivityKeys: O.Option<Reactivity.KeysInput> }
      ) => Atom.AtomResultFn<Input, A, E | NotSentElsewhere>
    >(
      2,
      <A, E>(
        self: (client: Client, input: Input) => Effect.Effect<A, E, AtomRegistry.AtomRegistry>,
        options: { readonly reactivityKeys: O.Option<Reactivity.KeysInput> }
      ): Atom.AtomResultFn<Input, A, E | NotSentElsewhere> =>
        apiRuntime.fn<Input>()(
          (input) => {
            const keys = options.reactivityKeys
            const sent = send((c) => self(c, input))
            return O.match(keys, {
              onNone: () => sent,
              onSome: (keys) => Effect.tap(sent, () => Effect.sync(() => invalidate(keys)))
            })
          },
          { concurrent: true }
        )
    )
  function ask<A, E>(use: (client: Client) => Effect.Effect<A, E>): Effect.Effect<A, E | NotSentElsewhere, Id> {
    return client.pipe(Effect.flatMap(use), asPressed)
  }
  return { query, write, send, ask }
}
