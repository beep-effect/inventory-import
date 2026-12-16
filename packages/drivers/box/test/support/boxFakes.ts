/**
 * Stand-ins for box-node-sdk in the Box driver's tests: the records a stand-in client answers with, readables that end
 * or stay open, a watch on the cancellation an SDK method was given, the forms an error is rendered in, and a check
 * that a schema round-trips.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import type * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Latch from "effect/Latch"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { BoxError } from "@beep/box/BoxError"

/**
 * The signed-in user a stand-in client answers with.
 *
 * @category constants
 */
export const userFull = { id: "user-id", login: "ada@example.com", name: "Ada Lovelace", type: "user" }

/**
 * A file record a stand-in client answers with.
 *
 * @category constants
 */
export const fileFull = { id: "file-id", name: "document.txt", type: "file" }

/**
 * The list of files an upload answers with.
 *
 * @category constants
 */
export const filesAnswer = { entries: [fileFull], totalCount: 1 }

/**
 * The error a call failed with; a call that succeeds fails the test.
 *
 * @category combinators
 */
export const failureOf = <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<E, never, R> =>
  self.pipe(Effect.flip, Effect.orDie)

const isAbortSignal = (value: unknown): value is AbortSignal => value instanceof AbortSignal

/**
 * A place to keep the signal a stand-in client was given, to look at after the call.
 *
 * @category constructors
 */
export const seenSignal = (): MutableRef.MutableRef<O.Option<AbortSignal>> => MutableRef.make(O.none())

/**
 * Keeps `value` in `ref` when it is a signal.
 *
 * @category programs
 */
export const keepSignal = (held: {
  readonly ref: MutableRef.MutableRef<O.Option<AbortSignal>>
  readonly value: unknown
}): MutableRef.MutableRef<O.Option<AbortSignal>> =>
  MutableRef.set(held.ref, O.some(held.value).pipe(O.filter(isAbortSignal)))

/**
 * Whether the kept signal is set and passes `check`.
 *
 * @category predicates
 */
export const signalHolds = (held: {
  readonly ref: MutableRef.MutableRef<O.Option<AbortSignal>>
  readonly check: (signal: AbortSignal) => boolean
}): boolean => MutableRef.get(held.ref).pipe(O.exists(held.check))

/**
 * A caller's own cancellation, and what a stand-in SDK method saw of it: `observe`, called by the method with the
 * signal it was given, aborts the caller's controller during the call and keeps whether the given signal was the
 * caller's own, and whether it was aborted before and after.
 *
 * @category constructors
 */
export const callerProbe = (): {
  readonly caller: AbortController
  readonly seen: MutableRef.MutableRef<
    O.Option<{ readonly own: boolean; readonly before: boolean; readonly after: boolean }>
  >
  readonly observe: (token: unknown) => void
} => {
  const caller = new AbortController()
  const seen = MutableRef.make<O.Option<{ readonly own: boolean; readonly before: boolean; readonly after: boolean }>>(
    O.none()
  )
  const observe = (token: unknown): void => {
    const given = O.some(token).pipe(O.filter(isAbortSignal))
    const before = O.exists(given, (signal) => signal.aborted)
    caller.abort()
    MutableRef.set(
      seen,
      O.map(given, (signal) => ({ own: signal === caller.signal, before, after: signal.aborted }))
    )
  }
  return { caller, seen, observe }
}

/**
 * The bytes of `text`, as UTF-8.
 *
 * @category converting
 */
export const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text)

/** One listener a stand-in readable holds, and whether it is called once only. */
type HeldListener = {
  readonly event: string
  readonly listener: (...args: ReadonlyArray<unknown>) => unknown
  readonly once: boolean
}

type Listener = HeldListener["listener"]

/** Adding or removing a listener of an event, as a Node emitter takes it: the event first, then the listener. */
type Subscribe = {
  (listener: Listener): (event: string) => StandInReadable
  (event: string, listener: Listener): StandInReadable
}

/**
 * What the driver and the platform's Node readable reader touch on the readable box-node-sdk answers with.
 *
 * @category models
 */
export type StandInReadable = {
  readonly readableEnded: boolean
  readonly destroyed: boolean
  readonly closed: boolean
  readonly read: () => unknown
  readonly pipe: () => StandInReadable
  readonly on: Subscribe
  readonly once: Subscribe
  readonly off: Subscribe
  readonly removeListener: Subscribe
  readonly listenerCount: (event: string) => number
  readonly destroy: () => StandInReadable
}

/**
 * A stand-in for the Node readable box-node-sdk answers with, built without Node's stream module: it gives `items`
 * in order and then ends, or stays open when `keepOpen` holds; `asked` opens each time it is read; `destroy` emits
 * `close` at once; and it keeps its listeners where a test can count them. It holds what the driver and the platform's
 * readable reader touch: `read`, `pipe`, `on`, `once`, `off`, `removeListener`, `listenerCount`, `destroy`,
 * `readableEnded`, `destroyed` and `closed`.
 */
const makeStandInReadable = (source: {
  readonly items: ReadonlyArray<unknown>
  readonly keepOpen: boolean
  readonly asked: Latch.Latch
}): StandInReadable => {
  const items = MutableRef.make(source.items)
  const held = MutableRef.make<ReadonlyArray<HeldListener>>([])
  const ended = MutableRef.make(false)
  const wasDestroyed = MutableRef.make(false)
  const listen = (entry: HeldListener): void => {
    MutableRef.update(held, A.append(entry))
  }
  const forget = (gone: Pick<HeldListener, "event" | "listener">): void => {
    const now = MutableRef.get(held)
    MutableRef.set(
      held,
      A.findFirstIndex(now, (entry) => entry.event === gone.event && entry.listener === gone.listener).pipe(
        O.match({ onNone: () => now, onSome: (index) => A.remove(now, index) })
      )
    )
  }
  const emit = (event: string): boolean => {
    const now = MutableRef.get(held)
    const called = A.filter(now, (entry) => entry.event === event)
    MutableRef.set(
      held,
      A.filter(now, (entry) => entry.event !== event || !entry.once)
    )
    for (const entry of called) entry.listener()
    return A.isReadonlyArrayNonEmpty(called)
  }
  const subscribe = (once: boolean): Subscribe =>
    dual(2, (event: string, listener: Listener): StandInReadable => {
      listen({ event, listener, once })
      return readable
    })
  const removeListener: Subscribe = dual(2, (event: string, listener: Listener): StandInReadable => {
    forget({ event, listener })
    return readable
  })
  const readable: StandInReadable = {
    get readableEnded(): boolean {
      return MutableRef.get(ended)
    },
    get destroyed(): boolean {
      return MutableRef.get(wasDestroyed)
    },
    get closed(): boolean {
      return MutableRef.get(wasDestroyed)
    },
    /** The next item, or `null` when there is none yet; an ending readable emits `end` the first time it runs out. */
    read: (): unknown => {
      source.asked.openUnsafe()
      const now = MutableRef.get(items)
      return A.head(now).pipe(
        O.match({
          onNone: () => {
            if (!source.keepOpen && !MutableRef.get(ended)) {
              MutableRef.set(ended, true)
              emit("end")
            }
            return null
          },
          onSome: (item) => {
            MutableRef.set(items, A.drop(now, 1))
            return item
          }
        })
      )
    },
    pipe: () => readable,
    on: subscribe(false),
    once: subscribe(true),
    off: removeListener,
    removeListener,
    listenerCount: (event) =>
      held.pipe(
        MutableRef.get,
        A.filter((entry) => entry.event === event)
      ).length,
    destroy: () => {
      MutableRef.set(wasDestroyed, true)
      emit("close")
      return readable
    }
  }
  return readable
}

/**
 * A readable that gives `items` and ends, as box-node-sdk answers a download or an event stream.
 *
 * @category constructors
 */
export const endingReadable = (items: ReadonlyArray<unknown>): StandInReadable =>
  makeStandInReadable({ items, keepOpen: false, asked: Latch.makeUnsafe(false) })

/**
 * A readable that gives `items` and then stays open; `asked` opens each time the readable is asked for more.
 *
 * @category constructors
 */
export const openReadable = (open: {
  readonly items: ReadonlyArray<unknown>
  readonly asked: Latch.Latch
}): StandInReadable => makeStandInReadable({ items: open.items, keepOpen: true, asked: open.asked })

/**
 * Waits until `readable` has emitted `close`, at once when it already has.
 *
 * @category programs
 */
export const whenClosed = (readable: StandInReadable): Effect.Effect<void> =>
  Effect.callback<void>((resume) => {
    if (readable.closed) {
      resume(Effect.void)
      return
    }
    readable.once("close", () => resume(Effect.void))
  })

/**
 * How many listeners `readable` still holds for the events a reader listens to.
 *
 * @category getters
 */
export const listenersOf = (
  readable: StandInReadable
): { readonly end: number; readonly error: number; readonly readable: number } => ({
  end: readable.listenerCount("end"),
  error: readable.listenerCount("error"),
  readable: readable.listenerCount("readable")
})

const encodeUnknownJson: (input: unknown) => Effect.Effect<string, S.SchemaError> = S.encodeUnknownEffect(
  S.fromJsonString(S.Unknown)
)

/**
 * Every form a Box error is rendered in: its encoded JSON, the JSON a serializer writes, its text, its message and
 * the text of a failed cause.
 *
 * @category converting
 */
export const renderedForms = Effect.fnUntraced(function* (
  errors: ReadonlyArray<BoxError>
): Effect.fn.Return<ReadonlyArray<string>, S.SchemaError> {
  const encoded = yield* Effect.forEach(errors, (error) => BoxError.FromJson.encodeEffect(error), { concurrency: 1 })
  const serialized = yield* Effect.forEach(errors, (error) => encodeUnknownJson(error), { concurrency: 1 })
  const written = A.flatMap(errors, (error) => [String(error), error.message, Cause.fail(error).pipe(Cause.pretty)])
  return A.flatten([encoded, serialized, written])
})

/**
 * Whether any of `texts` holds any of `sentinels`.
 *
 * @category predicates
 */
export const mentionsAny = (found: {
  readonly texts: ReadonlyArray<string>
  readonly sentinels: ReadonlyArray<string>
}): boolean => A.some(found.texts, (text) => A.some(found.sentinels, (sentinel) => Str.includes(sentinel)(text)))

/**
 * The options of a property test that runs its property the given number of times.
 *
 * @category constructors
 */
export const fcRuns = (runs: number): Arbitrary.CheckOptions & { readonly runs: number } => ({ runs })

/**
 * Encodes `value`, decodes it back and encodes it again: the two encoded forms are equal and the decoded value is
 * equivalent to `value`.
 *
 * @category programs
 */
export const roundTrips: <T, E>(round: {
  readonly schema: S.Codec<T, E>
  readonly value: T
}) => Effect.Effect<void, S.SchemaError> = Effect.fnUntraced(function* <T, E>(round: {
  readonly schema: S.Codec<T, E>
  readonly value: T
}): Effect.fn.Return<void, S.SchemaError> {
  const encode = S.encodeEffect(round.schema)
  const encoded = yield* encode(round.value)
  const decoded = yield* S.decodeEffect(round.schema)(encoded)
  const again = yield* encode(decoded)

  deepStrictEqual(again, encoded)
  assertTrue(S.toEquivalence(round.schema)(decoded, round.value))
})

/**
 * A property test that every value `arbitrary` makes round-trips through `schema` without its encoded shape drifting.
 *
 * @category programs
 */
export const roundTripProperty = <T, E>(property: {
  readonly name: string
  readonly schema: S.Codec<T, E>
  readonly arbitrary: Arbitrary.Arbitrary<T>
}): void =>
  it.effect.prop(property.name, [property.arbitrary], ([value]) => roundTrips({ schema: property.schema, value }), {
    arbitrary: fcRuns(25)
  })
