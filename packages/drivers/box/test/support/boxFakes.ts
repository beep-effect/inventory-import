/**
 * Stand-ins for box-node-sdk in the Box driver's tests: the records a stand-in client answers with, readables that end
 * or stay open, a watch on the cancellation an SDK method was given, the forms an error is rendered in, and a check
 * that a schema round-trips.
 *
 * @packageDocumentation
 */

import { Readable } from "node:stream"

import { it } from "@effect/vitest"
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import type * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import type * as Latch from "effect/Latch"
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

/**
 * A readable that gives `items` and ends, as box-node-sdk answers a download or an event stream.
 *
 * @category constructors
 */
export const endingReadable = (items: ReadonlyArray<unknown>): Readable => Readable.from(items)

/**
 * A readable that gives `items` and then stays open; `asked` opens each time the readable is asked for more.
 *
 * @category constructors
 */
export const openReadable = (open: {
  readonly items: ReadonlyArray<unknown>
  readonly asked: Latch.Latch
}): Readable => {
  const pending = open.items.values()
  return new Readable({
    objectMode: true,
    read(this: Readable) {
      open.asked.openUnsafe()
      const next = pending.next()
      if (next.done !== true) this.push(next.value)
    }
  })
}

/**
 * Waits until `readable` has emitted `close`, at once when it already has.
 *
 * @category programs
 */
export const whenClosed = (readable: Readable): Effect.Effect<void> =>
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
  readable: Readable
): { readonly end: number; readonly error: number; readonly readable: number } => ({
  end: readable.listenerCount("end"),
  error: readable.listenerCount("error"),
  readable: readable.listenerCount("readable")
})

const encodeUnknownJson = S.encodeUnknownEffect(S.UnknownFromJsonString)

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
export const roundTrips = <T, E>(round: {
  readonly schema: S.Codec<T, E>
  readonly value: T
}): Effect.Effect<void, S.SchemaError> => {
  const encode = S.encodeEffect(round.schema)
  return Effect.Do.pipe(
    Effect.bind("encoded", () => encode(round.value)),
    Effect.bind("decoded", ({ encoded }) => S.decodeEffect(round.schema)(encoded)),
    Effect.bind("again", ({ decoded }) => encode(decoded)),
    Effect.map(({ again, decoded, encoded }) => {
      deepStrictEqual(again, encoded)
      assertTrue(S.toEquivalence(round.schema)(decoded, round.value))
    })
  )
}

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
