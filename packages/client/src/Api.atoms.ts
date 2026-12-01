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
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as Reactivity from "effect/reactivity/Reactivity"

import { Invariant } from "@inventory/kernel/Invariant"

import type { NotSentElsewhere } from "./Member.atoms.ts"
import { asPressed, memberKey } from "./Member.atoms.ts"
import { pageRuntime } from "./PageRuntime.browser.ts"
import { isTransient } from "./SayError.rules.ts"
import { Out } from "./internal/out.schema.ts"
import { writeRetry } from "./internal/writeRetry.ts"

/**
 * How long an answer nobody is looking at is kept. A screen opened again within it shows that answer at once, marked
 * waiting, and asks again behind it (Benjamin: "Old rows at once, refreshed behind"); after it, the screen starts from
 * its skeleton. Five minutes. A sign-out lets every one go at once (`forgetReads`).
 */
export const keepUnwatched = Duration.minutes(5)

/**
 * The app's one runtime, for the screens of every web package. Its layer is the app's to give (`provideApi`); until it
 * does, every API atom fails with a defect naming the omission, which no screen should ever show.
 */
export const apiRuntime: Atom.AtomRuntime<unknown> = Effect.die(
  Invariant.make({ message: "The app did not provide the API's layer to the atom registry (provideApi)." })
).pipe(Layer.effectContext, Atom.runtime)

/**
 * The initial value that gives the runtime its layer, for `RegistryProvider`'s `initialValues` (or a test's registry).
 * The app passes the layer that provides the client tag of every web package it mounts; that is its promise, as with
 * the tag each package declares, and it is not checked here.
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

/** Says that what `keys` name has changed: every read registered under one of them asks again. */
export const invalidate = (keys: Reactivity.KeysInput): void => reactivity.invalidateUnsafe(keys)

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

/** The answer held when the new one says the same thing, Effect values included; otherwise the new one. */
export const keepWhenEqual: {
  <A>(answered: A): (held: O.Option<A>) => A
  <A>(held: O.Option<A>, answered: A): A
} = dual(2, <A>(held: O.Option<A>, answered: A): A =>
  O.isSome(held) && Eq.equals(held.value, answered) ? held.value : answered
)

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
 */
interface Beside<A> {
  readonly newer: number
  readonly given: O.Option<Given<A>>
}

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
 */
export const apiNow = (registry: AtomRegistry.AtomRegistry): DateTime.Utc =>
  pageRuntime().runSync(DateTime.now.pipe(Effect.provideContext(servicesIn(registry))))

/**
 * After everything that is running now: a write to an atom is never made from inside another atom's read. One turn of
 * the scheduler, on the API's runtime; it reads no clock (a sleep of zero on the wall clock is that same turn, and on a
 * test's clock no turn at all).
 */
export const later: {
  (act: () => void): (registry: AtomRegistry.AtomRegistry) => void
  (registry: AtomRegistry.AtomRegistry, act: () => void): void
} = dual(2, (registry: AtomRegistry.AtomRegistry, act: () => void): void => {
  pageRuntime().runFork(
    Effect.yieldNow.pipe(Effect.andThen(Effect.sync(act)), Effect.provideContext(servicesIn(registry)))
  )
})

/**
 * The next microtask, the turn a Promise's callback waited for: after everything that is running now, before the
 * browser handles another event or paints. What waits on it never runs inside the call that started it.
 */
export const nextMicrotask: Effect.Effect<void> = Effect.callback<void>((resume) => {
  queueMicrotask(() => resume(Effect.void))
})

/**
 * What to do once `self` has ended, given how it ended: what `.then(onSuccess, onFailure)` of its Promise did, an
 * interrupt included. `ended` never runs inside the call that started `self`: it waits for the next microtask
 * (`nextMicrotask`), as a Promise's callback did, so a stand-in that answers at once, or an answer delivered from
 * inside an atom registry's subscriber, never sets an atom from inside another atom's write. A throw in `ended` is
 * logged at Error. The Effect never fails, so a forked fiber ends quietly, as a handled Promise did.
 *
 * @example pageRuntime().runFork(call((api) => api.imports.get(input)).pipe(onceEnded((exit) => Exit.match(exit, {...}))))
 */
export const onceEnded: {
  <A, E>(ended: (exit: Exit.Exit<A, E>) => void): <R>(self: Effect.Effect<A, E, R>) => Effect.Effect<void, never, R>
  <A, E, R>(self: Effect.Effect<A, E, R>, ended: (exit: Exit.Exit<A, E>) => void): Effect.Effect<void, never, R>
} = dual(
  2,
  <A, E, R>(self: Effect.Effect<A, E, R>, ended: (exit: Exit.Exit<A, E>) => void): Effect.Effect<void, never, R> =>
    self.pipe(
      Effect.onExit((exit) =>
        nextMicrotask.pipe(
          Effect.andThen(Effect.sync(() => ended(exit))),
          Effect.catchCause((cause) => Effect.logError("A follow-up failed after its work ended", cause))
        )
      ),
      // `ended` was handed how it ended: nothing of it is left to say here.
      Effect.exit,
      Effect.asVoid
    )
)

/** The registry an atom is read in: a component reads it with `useAtomValue(registryOf)` to press a write (`press`). */
export const registryOf: Atom.Atom<AtomRegistry.AtomRegistry> = Atom.readable((get) => get.registry)

/**
 * A press of a write button that has a follow-up of its own (a toast, opening the review, a filter): sets `write` to
 * `value` at once, in the same click, then hands `ended` how the write's next answer ended, on the page's runtime. It
 * is atom-react's `useAtomSet(write, { mode: "promiseExit" })` with the Promise left out: the same set, then the same
 * wait (`AtomRegistry.getResult`, waiting suspended), whose subscription keeps the write alive until it has answered,
 * so the request outlives the screen. Two quick presses of one write may both read the same run's answer, as they did.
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
}

/** How long a read nobody looks at is kept: `keepUnwatched`, or the page's life for an answer that never changes. */
export type Keeping = "unwatched" | "page"

/** A hold on a read nobody looks at, and how to let it go before its time. */
interface Keep {
  readonly letGo: () => void
}

const cancelHold =
  (kept: MutableHashMap.MutableHashMap<string, Keep>) =>
  (member: string): void => {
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
      Effect.sleep(keeping === "page" ? Duration.infinity : keepUnwatched).pipe(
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
const heldByQueries: Array<{ readonly forget: () => void; readonly members: () => ReadonlyArray<string> }> = []

/**
 * Lets go of every read held for anyone, at once: on sign-out the previous person's rows leave memory (Benjamin:
 * "Keyed reads, and drop them on sign-out"), and whoever signs in next starts from the skeleton. A switch of
 * organization does not call this: the person's queries for the organization they left are kept for `keepUnwatched`
 * (a live read is not: it is closed the moment the page's member changes, `makeHolds`).
 */
export const forgetReads = (): void => {
  invalidate(everyRead)
  for (const query of heldByQueries) query.forget()
}

/** The members some read is held for, across every query: for the tests that hold `forgetReads` to its word. */
export const heldReadMembers = (): ReadonlyArray<string> => A.flatMap(heldByQueries, (query) => query.members())

/** How a live read of a model is held while nobody looks at it, by member. */
export interface Holds {
  /**
   * The member's read is no longer looked at. While that member is the page's, `held` is kept in `registry` for
   * `keepUnwatched`, and the hold an earlier leave took is let go; once the page's member is another (or nobody),
   * nothing is held and the read lets go of what it made for the member. When the time runs out, the hold ends and
   * the read lets go of it too, so nothing is left of it for that member.
   */
  readonly left: {
    (member: string, held: Atom.Atom<unknown>): (registry: AtomRegistry.AtomRegistry) => void
    (registry: AtomRegistry.AtomRegistry, member: string, held: Atom.Atom<unknown>): void
  }
  /**
   * The member's read is looked at again: the hold a leave took is let go, so its time runs only while nobody looks,
   * and a read on screen is never let go under it.
   */
  readonly looked: (member: string) => void
}

/**
 * The holds of a live read made outside `makeApiAtoms` (`watched`, `@inventory/client/Model`). Unlike a query's, a
 * member's read nobody looks at is kept for `keepUnwatched` only while that member is the page's: the moment the
 * page's member changes (another member, another organization, signed out) its hold ends and `leave` is called for
 * it, so no socket stays open for an account the page left (Benjamin, 2026-11-26: "Member id in the socket's
 * address", "One minute at most"). `leave` is called too when the time runs out. `forgetReads` lets every one go at
 * once and calls `forget`, which lets go of what the read made for each member. `members` names the members it holds
 * a read for, for `heldReadMembers`.
 */
export const makeHolds = (read: {
  readonly forget: () => void
  readonly leave: (member: string) => void
  readonly members: () => ReadonlyArray<string>
}): Holds => {
  const kept = MutableHashMap.empty<string, Keep>()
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
    left: dual(3, (registry: AtomRegistry.AtomRegistry, member: string, held: Atom.Atom<unknown>): void => {
      letGo(member)
      if (registry.get(memberKey) !== member) return read.leave(member)
      // Ends the hold the moment the page's member is another, and when its time is up.
      const stop = registry.subscribe(memberKey, (now) => {
        if (now === member) return
        letGo(member)
        read.leave(member)
      })
      const keep = keepFor(registry, held, "unwatched", () => {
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
    }),
    looked: letGo
  }
}

/** How a read behaves beyond its request. */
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
   * Asks the server again without ending a request that is out, for an answer no older than `since` (when the server
   * answered a write the answer must include: a request that left after that answer was served after the write). With no request out it is asked now. A request that started after `since` is
   * the answer wanted: nothing is asked. An earlier one, or any one when no `since` is given, is left to land, and
   * the read is asked once more when it does.
   */
  readonly askAgain: {
    (since: O.Option<DateTime.Utc>): (self: AtomRegistry.AtomRegistry) => void
    (self: AtomRegistry.AtomRegistry, since: O.Option<DateTime.Utc>): void
  }
}

/**
 * Only a read's answer: None until there is one, and the same object for as long as the server answers the same.
 * What is built from a read's data (a table's columns, a review of every row) is built from this, never from the read
 * itself: the read's `AsyncResult` is a new object every time it is asked again (waiting, then answered), and
 * everything built on it would be built again, twice per refresh, for an answer that did not change.
 *
 * Made once, beside the read, not inside another atom's read (each call makes a new atom).
 *
 * @example const facetValues = answerOf(itemFacets) // then: Atom.readable((get) => buildColumns(get(facetValues)))
 */
export const answerOf = <A, E>(read: Atom.Atom<AsyncResult.AsyncResult<A, E>>): Atom.Atom<O.Option<A>> =>
  Atom.withEquality(
    Atom.readable((get) => AsyncResult.value(get(read))),
    O.makeEquivalence((a, b) => a === b)
  )

/**
 * One atom per key, made on first use and held with an ordinary reference (`Atom.family` holds them weakly, and a
 * read made anew after a garbage collection starts empty). For reads per import: a tab opens a handful.
 */
export const perKey = <K, A>(make: (key: K) => A): ((key: K) => A) => {
  const made = MutableHashMap.empty<K, A>()
  return (key) =>
    O.match(MutableHashMap.get(made, key), {
      onSome: (made) => made,
      onNone: () => {
        const atom = make(key)
        MutableHashMap.set(made, key, atom)
        return atom
      }
    })
}

/** The atoms one web package makes against its client. */
export interface ApiAtoms<Id, Client> {
  /**
   * A read: its value is the answer as an `AsyncResult` with the endpoint's own failures. `reactivityKeys` names what
   * it shows, so a write that names one of them reads it again. A read whose arguments come from another atom reads
   * them with `get`: when they change it asks again and keeps the previous answer, marked waiting, until the new one
   * comes (the Items table's paging).
   */
  readonly query: {
    (options: QueryOptions): <A, E>(self: (client: Client, get: Atom.AtomContext) => Effect.Effect<A, E>) => Query<A, E>
    <A, E>(self: (client: Client, get: Atom.AtomContext) => Effect.Effect<A, E>, options: QueryOptions): Query<A, E>
  }
  /**
   * A write, made by setting the atom to its input. Every press runs on its own (a second press does not interrupt
   * the first); when it succeeds the reads under `reactivityKeys` are asked again. The write may read and set atoms
   * through the registry it runs in (the form it came from closed once the server took it), with no Promise to wait on.
   */
  readonly write: <Input>() => {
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
    const reads = MutableHashMap.empty<string, PerMember<A, E>>()
    // An answer given to a read nobody shows is held in its registry, by member, until the read takes it, is let go, or
    // the person signs out. Each hold names the read it holds: a request of a read already let go that lands late lets
    // go of its own hold only, never the one of the read made since for the same member.
    const givenHeld: Atom.Writable<HashMap.HashMap<string, GivenHold>> = Atom.writable(
      (get): HashMap.HashMap<string, GivenHold> => {
        get.addFinalizer(
          reactivity.registerUnsafe(everyRead, () => {
            const held = get.registry.get(givenHeld)
            get.registry.set(givenHeld, HashMap.empty())
            HashMap.forEach(held, (hold) => hold.release())
          })
        )
        return HashMap.empty()
      },
      (ctx, held: HashMap.HashMap<string, GivenHold>) => ctx.setSelf(held)
    ).pipe(Atom.keepAlive)
    const letGiven: {
      (member: string, of: O.Option<Atom.Atom<unknown>>): (registry: AtomRegistry.AtomRegistry) => void
      (registry: AtomRegistry.AtomRegistry, member: string, of: O.Option<Atom.Atom<unknown>>): void
    } = dual(3, (registry: AtomRegistry.AtomRegistry, member: string, of: O.Option<Atom.Atom<unknown>>): void =>
      O.match(HashMap.get(registry.get(givenHeld), member), {
        onNone: () => {},
        onSome: (hold) => {
          if (O.exists(of, (of) => hold.beside !== of)) return
          registry.update(givenHeld, HashMap.remove(member))
          hold.release()
        }
      })
    )
    const make = (member: string): PerMember<A, E> => {
      const beside = Atom.make<Beside<A>>({ newer: 0, given: O.none() })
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
              if (keeping !== "page" && Duration.isGreaterThan(age, freshEnough) && registry.getNodes().has(asked)) {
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
              const shown = O.orElse(
                O.map(registry.get(beside).given, (given) => given.answer),
                () => heldSuccess(get.self<AsyncResult.AsyncResult<A, E>>())
              )
              const landedAt = registry.get(beside)
              // Something newer was learned while it was out (an answer a screen gave, or a write this answer may not
              // include): asked once more, and what the screen gave stays on screen until that answer lands, so the
              // screen never steps back to what the server held when this request left.
              const again = keeping !== "page" && landedAt.newer !== start.newer
              later(registry, () => {
                if (!registry.getNodes().has(asked)) return
                if (again) return onceMore(registry)
                // Nothing was given while it was out: an answer given before it left is older than its answer, and is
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
                // what the screen shows, never an answer a screen gave, which would hide it. Ended to be asked again
                // is not an answer, and changes nothing.
                if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
                  const failedAt = registry.get(beside)
                  later(registry, () => O.map(failedAt.given, (given) => takenUp(registry, given)))
                }
              })
            )
          )
        })
      })
      // A stable parent of held. Its finalizer runs when held is evicted, after the registry's idle grace period.
      const eviction = Atom.readable((get): void => {
        get.addFinalizer(() => {
          if (O.exists(MutableHashMap.get(reads, member), (entry) => entry.held === held)) {
            MutableHashMap.remove(reads, member)
          }
        })
      }).pipe(Atom.setIdleTTL(Duration.zero))
      // What the screen shows: the answer a screen gave since the request last answered, else the request's. A given
      // answer carries the time it was given, so it grows stale as any answer does. Asking again asks the request.
      const held: Atom.Atom<AsyncResult.AsyncResult<A, E>> = Atom.readable(
        (get) => {
          get(eviction)
          const result = get(asked)
          return O.match(get(beside).given, {
            onNone: () => result,
            onSome: (given) =>
              AsyncResult.success<A, E>(given.answer, {
                waiting: result.waiting,
                timestamp: DateTime.toEpochMillis(given.at)
              })
          })
        },
        (refresh) => refresh(asked)
      )
      // Every return to a screen asks again behind the answer it shows: `held` outlives the screen by
      // `keepUnwatched` (kept below), this wrapper does not, so a screen that mounts it again starts a new look. An
      // answer under a second old counts as fresh, or a read answered before its first look would be asked twice. An
      // answer kept for the page is never asked again.
      const fresh = keeping === "page" ? held : Atom.swr(held, { staleTime: freshEnough })
      return {
        asked,
        beside,
        out,
        held,
        read: O.match(options.reactivityKeys, { onNone: () => fresh, onSome: (keys) => fresh.pipe(followKeys(keys)) })
      }
    }
    const forMember = (member: string): PerMember<A, E> =>
      O.match(MutableHashMap.get(reads, member), {
        onSome: (read) => read,
        onNone: () => {
          const made = make(member)
          MutableHashMap.set(reads, member, made)
          return made
        }
      })
    // The reads nobody looks at, each kept by a hold this module has on it for `keepUnwatched`.
    const kept = MutableHashMap.empty<string, Keep>()
    const stopKeeping = cancelHold(kept)
    const startKeeping: {
      (member: string, entry: PerMember<A, E>): (registry: AtomRegistry.AtomRegistry) => void
      (registry: AtomRegistry.AtomRegistry, member: string, entry: PerMember<A, E>): void
    } = dual(3, (registry: AtomRegistry.AtomRegistry, member: string, entry: PerMember<A, E>): void => {
      stopKeeping(member)
      MutableHashMap.set(
        kept,
        member,
        keepFor(registry, entry.held, keeping, () => {
          MutableHashMap.remove(kept, member)
          // Kept as long as the read was, and no longer: an answer a screen gave it goes with it.
          if (registry.getNodes().has(entry.beside)) {
            registry.update(entry.beside, (now) => ({ ...now, given: O.none() }))
          }
          if (registry.getNodes().has(givenHeld)) letGiven(registry, member, O.some(entry.beside))
        })
      )
    })
    heldByQueries.push({
      forget: () => {
        MutableHashMap.forEach(kept, (keep) => keep.letGo())
        MutableHashMap.clear(kept)
        MutableHashMap.clear(reads)
      },
      members: () => reads.pipe(MutableHashMap.keys, A.fromIterable)
    })
    // The member it last read for, so a refresh of this atom (an optimistic write's, when the last one has answered)
    // reaches the read it shows. One registry holds it in the app; a test that makes several shares the key "".
    let shown = ""
    // Goes up when the read is let go (`letGo`): a screen that still shows it reads anew, from the server.
    const letGoes = Atom.make(0)
    const atom = Atom.writable(
      (get) => {
        get(letGoes)
        const member = get(memberKey)
        shown = member
        const entry = forMember(member)
        const { read } = entry
        // Shown again: the screen holds it now. When it is let go (the screen left, or another member), it is kept,
        // unless the read itself was let go meanwhile (what it showed is gone on the server): then nothing is.
        stopKeeping(member)
        get.addFinalizer(() => {
          if (O.exists(MutableHashMap.get(reads, member), (now) => now === entry)) {
            if (get.registry.getNodes().has(entry.held)) startKeeping(get.registry, member, entry)
            else MutableHashMap.remove(reads, member)
          }
        })
        get.subscribe(read, (value) => get.setSelf(value))
        return get.once(read)
      },
      // An answer put in place for whoever is signed in now, whether or not a screen shows this read yet.
      (ctx, answer: A) => {
        const member = ctx.get(memberKey)
        const { beside } = forMember(member)
        const registry = ctx.get(registryOf)
        if (!O.exists(HashMap.get(registry.get(givenHeld), member), (hold) => hold.beside === beside)) {
          letGiven(registry, member, O.none())
          const release = registry.mount(beside)
          const hold: GivenHold = { beside, release }
          registry.update(givenHeld, HashMap.set(member, hold))
        }
        ctx.set(beside, { newer: ctx.get(beside).newer + 1, given: O.some({ answer, at: apiNow(registry) }) })
      },
      (refresh) => refresh(forMember(shown).read)
    )
    return Object.assign(atom, {
      letGo: (registry: AtomRegistry.AtomRegistry) => {
        const member = registry.get(memberKey)
        stopKeeping(member)
        letGiven(registry, member, O.none())
        MutableHashMap.remove(reads, member)
        // A screen that still shows it is not left on an answer nothing refreshes: it asks the server now.
        registry.update(letGoes, (count) => count + 1)
      },
      peek: (registry: AtomRegistry.AtomRegistry): O.Option<A> =>
        O.flatMap(MutableHashMap.get(reads, registry.get(memberKey)), (per) => {
          // Only what the registry already holds is looked at: looking at a read it does not hold would ask the server.
          const nodes = registry.getNodes()
          return O.orElse(
            nodes.has(per.beside) ? O.map(registry.get(per.beside).given, (given) => given.answer) : O.none(),
            () => (nodes.has(per.held) ? AsyncResult.value(registry.get(per.held)) : O.none())
          )
        }),
      askAgain: dual<
        (since: O.Option<DateTime.Utc>) => (self: AtomRegistry.AtomRegistry) => void,
        (self: AtomRegistry.AtomRegistry, since: O.Option<DateTime.Utc>) => void
      >(2, (self: AtomRegistry.AtomRegistry, since: O.Option<DateTime.Utc>) => {
        O.map(MutableHashMap.get(reads, self.get(memberKey)), (per) =>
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
      (options: {
        readonly reactivityKeys: O.Option<Reactivity.KeysInput>
      }) => <A, E>(
        self: (client: Client, input: Input) => Effect.Effect<A, E, AtomRegistry.AtomRegistry>
      ) => Atom.AtomResultFn<Input, A, E | NotSentElsewhere>,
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
    return asPressed(Effect.flatMap(client, use))
  }
  return { query, write, send, ask }
}
