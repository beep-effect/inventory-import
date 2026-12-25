/**
 * A model small enough to hold the kit's model atoms to their word, declared here because this package may not import a
 * context's domain (the boundaries law): one aggregate with a command, one that dies and one behind a session of its own
 * that can be refused, one view with a middleware and a rejection whose state is the aggregate's own (so the
 * aggregate's `predict` runs on what a screen holds of it), one projection that writes each counter's total into a store
 * of its own, two queries over that store (one that waits for the projection, one that does not), one stream a second
 * projection writes with each counter's bumps, and the Api over them. Nothing in the app is shaped like it; it stands for any model's Api.
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Types from "effect/Types"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import * as Domain from "@alchemy.run/domain"
import { vi } from "vitest"

import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"

import { answersAfter } from "./TestWorld.fixture"

/**
 * The counter one row is about
 *
 * @see {@link CounterId.Encoded} for the counter id supplied as a string
 * @category models
 */
export const CounterId = S.String.pipe(S.brand("CounterId")).annotate({ description: "The counter one row is about" })
export type CounterId = typeof CounterId.Type
export declare namespace CounterId {
  /**
   * The input representation of `CounterId`.
   *
   * @see {@link CounterId} for the schema that checks the counter id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** One counter per test, so no test reads another's. */
export const CounterIds = {
  press: CounterId.make("c-press"),
  resend: CounterId.make("c-resend"),
  shared: CounterId.make("c-shared"),
  refused: CounterId.make("c-refused"),
  switched: CounterId.make("c-switch"),
  judged: CounterId.make("c-judged"),
  asked: CounterId.make("c-asked"),
  kept: CounterId.make("c-kept"),
  left: CounterId.make("c-left"),
  forgotten: CounterId.make("c-forgotten"),
  forgottenLooked: CounterId.make("c-forgotten-looked"),
  forgottenShown: CounterId.make("c-forgotten-shown"),
  expired: CounterId.make("c-expired"),
  returned: CounterId.make("c-returned"),
  unsigned: CounterId.make("c-unsigned"),
  unsignedToo: CounterId.make("c-unsigned-too"),
  lost: CounterId.make("c-lost"),
  taken: CounterId.make("c-taken"),
  overdrawn: CounterId.make("c-overdrawn"),
  nobody: CounterId.make("c-nobody"),
  predicted: CounterId.make("c-predicted"),
  refusedBeside: CounterId.make("c-refused-beside"),
  predictedRefused: CounterId.make("c-predicted-refused"),
  behind: CounterId.make("c-behind"),
  nothing: CounterId.make("c-nothing"),
  followed: CounterId.make("c-followed"),
  followedAgain: CounterId.make("c-followed-again"),
  followedSwitched: CounterId.make("c-followed-switched")
} as const

export class Bumped extends Domain.Event("Bumped", {
  total: S.Int.annotateKey({ description: "The counter's total after it" })
}) {}

export class Bump extends Domain.Command("Bump", {
  input: {
    counterId: CounterId.annotateKey({ description: "The counter it adds to" }),
    by: S.Int.annotateKey({ description: "How much it adds" })
  },
  events: [Bumped]
}) {}

/** A take would leave the counter below zero: refused, and nothing is recorded. */
export class BelowZero extends Domain.Rejection("BelowZero", {
  total: S.Int.annotateKey({ description: "The counter's total, which the take would pass" })
}) {
  static readonly is = S.is(this)
}

/** The commands' session: who sends, or `NotSignedIn` when nobody is signed in. Its server half is the test's. */
export class Signed extends RpcMiddleware.Service<Signed>()("@inventory/client/test/Counting.fixture/Signed", {
  error: NotSignedIn
}) {}

/** Takes from a counter, as the person signed in: refused when it would leave the counter below zero. */
export class Take extends Domain.Command("Take", {
  middleware: [Signed],
  input: {
    counterId: CounterId.annotateKey({ description: "The counter it takes from" }),
    by: S.Int.annotateKey({ description: "How much it takes" })
  },
  events: [Bumped],
  rejects: [BelowZero]
}) {}

/** A command whose handler has a bug: it dies, which the model's server answers with its one undeclared failure. */
export class Break extends Domain.Command("Break", {
  input: { counterId: CounterId.annotateKey({ description: "The counter it is sent to" }) },
  events: [Bumped]
}) {}

class Total extends S.Opaque<Total, { readonly brand: unique symbol }>()(
  S.Struct({
    total: S.Int.annotateKey({ description: "The sum of every bump" }).pipe(S.withConstructorDefault(Effect.succeed(0)))
  }).annotate({
    description: "A counter's total"
  })
) {}

export class Counter extends Domain.Aggregate("Counter", {
  id: CounterId,
  state: Total,
  initial: Total.make({}),
  commands: [Bump, Break, Take],
  keyOf: (command) => command.counterId,
  decide: {
    // A bump by nothing records nothing.
    Bump: (counter, command) => (command.by === 0 ? [] : [Bumped.make({ total: counter.total + command.by })]),
    Take: Effect.fn("Counter.Take")(function* (counter, command): Effect.fn.Return<ReadonlyArray<Bumped>, BelowZero> {
      if (counter.total - command.by < 0) return yield* BelowZero.make({ total: counter.total })
      return [Bumped.make({ total: counter.total - command.by })]
    }),
    Break: () => Effect.die(new Error("Cannot read properties of undefined (reading 'total') at Counter.ts:12"))
  },
  evolve: { Bumped: (_, event) => Total.make({ total: event.total }) }
}) {}

/** The view's refusal: a total over a hundred is not shown to anyone. */
export class TooHigh extends Domain.Rejection("TooHigh") {}

/** The reads' middleware: it lets everyone in, counts how often it judged, and may say how long its verdict holds. */
export class Judged extends RpcMiddleware.Service<Judged>()("@inventory/client/test/Counting.fixture/Judged") {}

export class CounterTotal extends Domain.View("CounterTotal", {
  from: [Counter],
  key: Counter,
  middleware: [Judged],
  rejects: [TooHigh],
  state: Total,
  initial: Total.make({}),
  evolve: { Bumped: (_, event) => Total.make({ total: event.total }) }
}) {}

/** Who may read a key: anyone, until its total passes a hundred. */
export const CounterTotalLive = CounterTotal.toLayer(
  Effect.succeed(
    Effect.fn(function* (_request, counter): Effect.fn.Return<void, TooHigh> {
      if (O.exists(O.fromNullishOr(counter), (counter) => counter.total > 100)) return yield* TooHigh.make()
    })
  )
)

/**
 * The counter row written by the projection
 *
 * @see {@link CounterRowValue.Encoded} for input fields such as `counterId` and `total`
 * @category models
 */
export class CounterRowValue extends S.Opaque<CounterRowValue, { readonly brand: unique symbol }>()(
  S.Struct({
    counterId: CounterId.annotateKey({ description: "The counter whose total is stored" }),
    total: Bumped.fields.total
  }).annotate({ description: "The counter row written by the projection" })
) {}

export declare namespace CounterRowValue {
  /**
   * The input representation of `CounterRowValue`.
   *
   * @see {@link CounterRowValue} for the schema that checks input fields such as `counterId` and `total`
   * @category models
   */
  export interface Encoded {
    readonly counterId: string
    readonly total: number
  }
}

/** Where the projection writes each counter's total, and what the queries read: a store the model does not own. */
export interface CounterRowStoreShape {
  /** Writes a counter's total. */
  readonly write: (row: CounterRowValue) => Effect.Effect<void>
  /** A counter's total as the store holds it: 0 before its first row. */
  readonly read: (counterId: string) => Effect.Effect<number>
}
export class CounterRowStore extends Context.Service<CounterRowStore, CounterRowStoreShape>()(
  "@inventory/client/test/Counting.fixture/CounterRowStore"
) {}

/** The store in memory, one per host. */
const counterRowsMemory = Layer.sync(CounterRowStore, () => {
  const rows = MutableHashMap.empty<string, number>()
  const write: CounterRowStoreShape["write"] = (row) =>
    Effect.sync(() => MutableHashMap.set(rows, row.counterId, row.total))
  // A counter with no row yet has a total of 0, as the aggregate starts.
  const read: CounterRowStoreShape["read"] = (counterId) =>
    Effect.sync(() =>
      rows.pipe(
        MutableHashMap.get(counterId),
        O.match({
          onNone: () => Counter.definition.initial.total,
          onSome: (total) => total
        })
      )
    )
  return CounterRowStore.of({ write, read })
})

/** Each counter's total, written into the store after the command, as a projection writes a table. */
export class CounterRows extends Domain.Projection("CounterRows", { from: [Counter], key: Counter, on: [Bumped] }) {}

const CounterRowsLive = CounterRows.toLayer(
  Effect.gen(function* () {
    const store = yield* CounterRowStore
    return (batch) =>
      Effect.forEach(
        batch,
        (input) => store.write(CounterRowValue.make({ counterId: input.key.id, total: input.event.total })),
        {
          concurrency: 1,
          discard: true
        }
      )
  })
)

/** A counter's total as the store holds it, once the store has the writes named in `atLeast`. */
export class CounterRow extends Domain.Query("CounterRow", {
  input: { counterId: CounterId.annotateKey({ description: "The counter whose row is read" }) },
  success: S.Int,
  waitsFor: [CounterRows]
}) {}

/** The same read with nothing to wait for: `atLeast` is ignored. */
export class CounterRowUnwaited extends Domain.Query("CounterRowUnwaited", {
  input: { counterId: CounterId.annotateKey({ description: "The counter whose row is read" }) },
  success: S.Int
}) {}

const CounterRowLive = CounterRow.toLayer(
  CounterRowStore.pipe(
    Effect.service,
    Effect.map((store) => (input) => store.read(input.counterId))
  )
)
const CounterRowUnwaitedLive = CounterRowUnwaited.toLayer(
  CounterRowStore.pipe(
    Effect.service,
    Effect.map((store) => (input) => store.read(input.counterId))
  )
)

/** Every change of a counter, in order: the log a screen follows from the last entry it has. */
export class CounterLog extends Domain.Stream("CounterLog", { key: Counter, entries: [Bumped] }) {}

/** Writes each change of a counter into its log. */
export class CounterLogRows extends Domain.Projection("CounterLogRows", {
  from: [Counter],
  key: Counter,
  on: [Bumped],
  writes: [CounterLog]
}) {}

const CounterLogRowsLive = CounterLogRows.toLayer(
  Effect.gen(function* () {
    const log = yield* CounterLog
    return (batch) =>
      Effect.forEach(batch, (input) => log.append(input, input.event), { concurrency: 1, discard: true })
  })
)

export class Counting extends Domain.Model("Counting", {
  aggregates: [Counter],
  views: [CounterTotal],
  projections: [CounterRows, CounterLogRows],
  streams: [CounterLog],
  queries: [CounterRow, CounterRowUnwaited]
}) {}

export class CountingApi extends Domain.Api("CountingApi", { model: Counting }) {}

/**
 * WebCrypto's digest answered at once while a host is up. The model fingerprints each command its caller names by id
 * (`sha256Object` of `alchemy/Util/sha256`, which `Model.ts` reads since 3b8fa1b) with `crypto.subtle.digest`, which
 * finishes on a worker thread: `settle`'s turns of the scheduler cannot wait for it, and a test that presses and then
 * settles would read the press half done. Here every fingerprint is the same 32 bytes, so this host does not tell one
 * id sent with two inputs (`CommandIdReused`) from a resend: no test of it sends one. Put back when the host's scope
 * closes.
 */
const digestAtOnce = Layer.effectDiscard(
  Effect.acquireRelease(
    Effect.sync(() => vi.spyOn(globalThis.crypto.subtle, "digest").mockResolvedValue(new ArrayBuffer(32))),
    (digest) => Effect.sync(() => digest.mockRestore())
  )
)

/** The model hosted on `platform` (the library's memory host, or one made with its control in hand). */
export const countingOn = (platform: typeof Domain.InMemory) =>
  Counting.layer(
    Layer.mergeAll(CounterTotalLive, CounterRowsLive, CounterLogRowsLive, CounterRowLive, CounterRowUnwaitedLive)
  ).pipe(Layer.provide(counterRowsMemory), Layer.provide(platform), Layer.merge(digestAtOnce))

/** The model hosted in memory, as one Layer for every client a test connects. */
export const CountingHost = countingOn(Domain.InMemory)

/**
 * The middleware's server half: `judged` counts each time it ran, and `holds` (when given) is how long its verdict
 * holds, so a live read open longer is closed by the server and judged again.
 */
export const judging = (holds: O.Option<Duration.Duration>) => {
  const judged = MutableRef.make(0)
  const layer = Layer.succeed(
    Judged,
    Effect.fn(function* (effect): Effect.fn.Return<RpcMiddleware.SuccessValue, Types.unhandled> {
      // Judged a moment after it is asked, as a server's session lookup is: a read's first state never comes at once.
      // 5 ms on the clock of the host's runtime, which is the test's own when the test builds the host (`answersAfter`).
      yield* answersAfter("5 millis")(Effect.void)
      MutableRef.update(judged, Num.increment)
      yield* O.match(holds, {
        onNone: () => Effect.void,
        onSome: (holds) =>
          Effect.flatMap(Clock.currentTimeMillis, (now) => Domain.setExpiry(now + Duration.toMillis(holds)))
      })
      return yield* effect
    })
  )
  return { judged, layer }
}

/**
 * The commands' session's server half: everyone is let in, or (`signedIn` false) nobody is, refused as the app's
 * session refuses a call with no one signed in.
 */
export const signing = (signedIn: boolean) =>
  Layer.succeed(Signed, (effect) =>
    signedIn ? effect : Effect.fail(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
  )
