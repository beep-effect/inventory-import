/**
 * The browser's seam to a model's Api (`@alchemy.run/domain`) as atoms, with no model in it: a web package passes the
 * key of the client the app's layer provides (`UsageApi.Client`), as it passes its HTTP client's key to `makeApiAtoms`,
 * and gets back that kit's reads and writes over it plus what a model adds. The rules this file protects: one press
 * is one command, with one command id made at the press and sent again unchanged on every resend of it, so a resend
 * after a lost answer is given the first receipt and decides nothing twice (node_modules/@alchemy.run/domain/src/Api.ts,
 * `CommandOptions.commandId`); a press shows the model's own prediction of it at once (the aggregate's `predict`,
 * folded by the view's `evolve`), never interrupts another, is taken back the moment it is refused, and leaves the
 * screen only when the view delivers the entry its command id made, so the screen never steps back to what it held
 * before; a read after a write waits for that write by its receipt (`atLeast`), the receipts kept for the member who
 * pressed and sent only to the reads under the keys the command names, each read dropping one once it has answered
 * with it; and a watched key is one member's: it is opened on a client made for the page's member alone
 * (`LiveReads`), which the app builds with the member's id in the socket's address, and closed the moment the page's
 * member changes, so no socket stays open for an account the page left and the new member starts from nothing instead
 * of seeing the last one's state. Its pushed changes reach the screen with nothing asked again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import type * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Hash from "effect/Hash"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import type * as Reactivity from "effect/reactivity/Reactivity"
import * as RpcClientError from "effect/rpc/RpcClientError"

import { perKey } from "@beep/browser/PerKey.runtime"

import { NotSignedIn } from "@inventory/kernel/AccessError"
import { RequestId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import type { ApiAtoms, Query, QueryOptions } from "./Api.runtime.ts"
import { apiRuntime, invalidate, keepUnwatched, later, makeApiAtoms, makeHolds } from "./Api.runtime.ts"
import { newRequestId } from "./ApiRuntime.runtime.ts"
import { askedAgainWhenBack } from "./Connection.atoms.ts"
import { ConsistencyTimeout } from "./ConsistencyTimeout.schema.ts"
import type { Keeping } from "./Keeping.schema.ts"
import { keptOfMember, member as memberAtom, memberKey } from "./Member.atoms.ts"
import { keyOfMember } from "./Member.rules.ts"
import type { NotSentElsewhere } from "./Member.runtime.ts"
import { onceSignedInKnown, readAsPageMember, refusedForWantOfAMember, sentAsPageMember } from "./Member.runtime.ts"
import { Owed } from "./Owed.schema.ts"
import type { Frame } from "./ReadFrame.schema.ts"
import { ReadFrame, readFrameOf } from "./ReadFrame.schema.ts"
import { Commit, Committed } from "./Receipt.schema.ts"

export { Commit } from "./Receipt.schema.ts"

/**
 * What a press sends beside its input: the command's id, made once at the press. The library takes it as
 * `commandId`; it is the kernel's `RequestId`, the key the kit already makes once per action a person takes.
 */
export class Sent extends S.Opaque<Sent, { readonly brand: unique symbol }>()(
  S.Struct({ commandId: RequestId.annotateKey({ description: "The id made once for this press" }) }).annotate({
    identifier: "@inventory/client/Model/Sent",
    description: "The command id made once per press."
  })
) {}
/** Command metadata as encoded by `Sent`. */
export declare namespace Sent {
  export interface Encoded {
    readonly commandId: RequestId.Encoded
  }
}

/**
 * How a model's live reads reach it: `liveClient` is the client one member's live read is opened on (none: nobody is
 * signed in), made for that read alone when it opens and closed with it, never the page's client its commands go
 * through. The app builds it on its model's Api with the member's id in the socket's address (Benjamin, 2026-11-26:
 * "Member id in the socket's address"), for example `(member) => UsageApi.layerClientWebSocket(addressOf(member))`,
 * and what it needs besides (the HTTP client, the WebSocket constructor) comes from the app's layer (`provideApi`).
 * The library puts the read in the address's query (`?read=`), so the member's id goes in its path. The member never
 * changes for an open read: when the page's member changes the read is closed and another is opened.
 */
export interface LiveReads<Id, R> {
  readonly liveClient: (member: O.Option<Member>) => Layer.Layer<Id, never, R>
}

/** A watched key's state as the screen reads it: the view's snapshots as they are pushed. */
export type Watched<A, E> = Atom.Atom<AsyncResult.AsyncResult<A, E | Cause.NoSuchElementError>>

/**
 * A view key's state and the cursor it is valid at, as its `watch` sends it (the library's `Read.ViewSnapshot`): `state`
 * is `null` for a key with nothing in it yet, `cursor` is the `seq` of the last entry the key had when it was read, and
 * `position` is the address of the last fact the key applied (the stream it was written to and its `seq` there, as a
 * command's receipt names its commit), `null` before it applied one.
 */
export interface Snapshot<S> {
  readonly state: S | null
  readonly cursor: number
  readonly position: { readonly stream: string; readonly seq: number } | null
}

/**
 * A frame of a view key's `events`, as far as the kit reads it: an entry, with the id of the command that made it and
 * its `seq` (the library's `View.Entry`), or the marker that the history has been sent (`Read.CaughtUp`).
 */
export type { Frame } from "./ReadFrame.schema.ts"

/**
 * What a model says a command would do, decided on the screen (the library's `Aggregate.Prediction`, as
 * `<Aggregate>.predict` gives it): the events it would record, each with the envelope the server would stamp; or a
 * rejection; or that only the server can tell. Only `Accepted` changes what the screen shows; the command is sent
 * whatever it says, and the server decides.
 */
export type Prediction<Ev, Env> =
  | { readonly _tag: "Accepted"; readonly events: ReadonlyArray<Ev>; readonly envelopes: ReadonlyArray<Env> }
  | { readonly _tag: "Rejected" }
  | { readonly _tag: "Unpredictable" }

/**
 * What a prediction is given beside the state and the input, as the server gives `decide` (the library's
 * `PredictOptions`, less `context`): the time, the key's version, the press's command id, and the page's member, from
 * whom the web package builds the actor its command's middleware would provide (`context`).
 */
export class PredictAt extends S.Opaque<PredictAt, { readonly brand: unique symbol }>()(
  S.Struct({
    now: S.DateTimeUtc.annotateKey({ description: "When the press was made" }),
    version: S.Finite.annotateKey({ description: "The key's version before this predicted command" }),
    commandId: RequestId.annotateKey({ description: "The id sent with this press" }),
    member: S.Option(Member).annotateKey({ description: "The page member who supplies the prediction actor" })
  }).annotate({
    identifier: "@inventory/client/Model/PredictAt",
    description: "The timestamp, version, command id and member for a press's prediction."
  })
) {}
/** Prediction metadata as encoded by `PredictAt`. */
export declare namespace PredictAt {
  export interface Encoded {
    readonly now: DateTime.Utc
    readonly version: number
    readonly commandId: RequestId.Encoded
    readonly member: O.Option<Member.Encoded>
  }
}

/**
 * How one press changes what one view key shows until the server settles it, made from a `Predicting`
 * (`predicted` or `byHand`) and given to a command as its `shows`. Its parts are the command's to call.
 */
export interface PendingChange<Input> {
  /** Puts the press's change on the key it is about, if the screen holds that key's state now. */
  readonly put: {
    (
      input: Input,
      pressed: { readonly sent: Sent; readonly now: DateTime.Utc }
    ): (registry: AtomRegistry.AtomRegistry) => void
    (
      registry: AtomRegistry.AtomRegistry,
      input: Input,
      pressed: { readonly sent: Sent; readonly now: DateTime.Utc }
    ): void
  }
  /** The press has answered: a failure takes its change off at once; a success says what it committed. */
  readonly answered: {
    (input: Input, sent: Sent, exit: Exit.Exit<unknown, unknown>): (registry: AtomRegistry.AtomRegistry) => void
    (registry: AtomRegistry.AtomRegistry, input: Input, sent: Sent, exit: Exit.Exit<unknown, unknown>): void
  }
}

/**
 * How a web package follows one view with each press's predicted change on top: the view's `watch` and `events` for
 * a key (`(api, key) => api.ImportStatus.watch(key)`, `(api, key) => api.ImportStatus.events(key)`), and the view's own
 * fold of one event (`(key, state, event, envelope) => ImportStatus.evolve(state, { name, event, source, envelope })`,
 * the library's static `View.evolve`), so a predicted event changes the screen as the server's view will.
 */
export interface PredictedRead<Client, K, S, Ev, Env, E, E2> {
  readonly watch: {
    (key: K): (client: Client) => Stream.Stream<Snapshot<S>, E>
    (client: Client, key: K): Stream.Stream<Snapshot<S>, E>
  }
  readonly events: {
    (key: K): (client: Client) => Stream.Stream<Frame, E2>
    (client: Client, key: K): Stream.Stream<Frame, E2>
  }
  readonly fold: {
    (state: S | null, event: Ev, envelope: Env): (key: K) => S | null
    (key: K, state: S | null, event: Ev, envelope: Env): S | null
  }
}

/** One view followed with the presses still on their way shown on top. */
export interface Predicting<K, S, Ev, Env, E> {
  /**
   * The key's snapshot with every change still on its way applied on top, in the order they were pressed, and marked
   * waiting while there is one. Screens read this atom.
   */
  readonly shown: (key: K) => Watched<Snapshot<S>, E>
  /** The command ids of the presses whose change the key still shows, oldest first. */
  readonly pending: (key: K) => Atom.Atom<ReadonlyArray<string>>
  /**
   * A command an aggregate decides: its change is the model's own prediction, run on the state the screen shows
   * (`(state, input, at) => Import.predict(state ?? initial, command, { ...at, context })`). `Rejected` and
   * `Unpredictable` show nothing.
   */
  readonly predicted: <Input>(spec: {
    readonly key: (input: Input) => K
    readonly predict: {
      (input: Input, at: PredictAt): (state: S | null) => Prediction<Ev, Env>
      (state: S | null, input: Input, at: PredictAt): Prediction<Ev, Env>
    }
  }) => PendingChange<Input>
  /** A command with no `predict` (a Decision's): its change given by hand, as an optimistic write gives it. */
  readonly byHand: <Input>(spec: {
    readonly key: (input: Input) => K
    readonly apply: {
      (input: Input): (state: S | null) => S | null
      (state: S | null, input: Input): S | null
    }
  }) => PendingChange<Input>
}

/** How a model command behaves beyond its send. */
export interface CommandOptions<Input> {
  /**
   * What it changes: the HTTP reads under these keys are asked again when it succeeds, and the model reads under them
   * (`queried`) wait for its receipt.
   */
  readonly reactivityKeys: O.Option<Reactivity.KeysInput>
  /** What the screen shows of a press until the server settles it, made by a `Predicting`. */
  readonly shows: O.Option<PendingChange<Input>>
}

/** How a model's read behaves beyond its request. */
export interface QueriedOptions {
  /** What it shows: a command that names one of these keys has its receipt waited for by this read. */
  readonly reactivityKeys: Reactivity.KeysInput
  /** How long it is kept while nobody looks (`Keeping`). */
  readonly keep: Keeping
}

/** A model's read: the HTTP kit's `Query`, and what it still owes the writes it waits for. */
export interface Queried<A, E> extends Query<A, E> {
  /** The receipts this read will send as `atLeast` the next time it is asked, oldest first. */
  readonly receiptsOf: (registry: AtomRegistry.AtomRegistry) => ReadonlyArray<Commit>
  /**
   * Asks it again by itself after a failure that may pass (`liveReadMayPass`: the transport, or the store still behind
   * the write it waited for, `ConsistencyTimeout`), while a screen mounts this (`askedAgainWhenBack`).
   */
  readonly back: Atom.Atom<void>
}

/**
 * The atoms one web package makes against a model's client: the HTTP kit's, its `query` asking a read the model
 * refused for want of a member again as the page's member (`readAsPageMember`), and a model's command, read, watch and
 * predicted view.
 */
export interface ModelAtoms<Id, Client> extends ApiAtoms<Id, Client> {
  /**
   * A command, sent by setting the atom to its input. Every press runs on its own with its own command id (`Sent`),
   * made before the send and kept for it: a failure that may pass is sent again, twice at most, with that same id, so
   * the model gives the first receipt instead of deciding again. A refusal is never sent again, except one for want of
   * a member, which is sent again as the page's member or not at all (`sentAsPageMember`). Its change (`shows`) is on
   * screen from the press until the view delivers the entry its command id made, and is taken off at once when it
   * fails. When it succeeds its receipt is kept for the page's member under `reactivityKeys`, for the model reads
   * under them to wait for, and the HTTP reads under them are asked again.
   */
  readonly command: <Input>() => {
    (
      options: CommandOptions<Input>
    ): <A, E>(
      self: (client: Client, input: Input, sent: Sent) => Effect.Effect<A, E>
    ) => Atom.AtomResultFn<Input, A, E | NotSentElsewhere>
    <A, E>(
      self: (client: Client, input: Input, sent: Sent) => Effect.Effect<A, E>,
      options: CommandOptions<Input>
    ): Atom.AtomResultFn<Input, A, E | NotSentElsewhere>
  }
  /**
   * A model's query (or a view's or stream's read that takes `atLeast`), as the HTTP kit's `query` holds it, asked
   * with the receipts it owes: `self` passes `atLeast` on (`(api, get, atLeast) => api.ItemsPage(input, { atLeast })`).
   * It owes a receipt of every command of the page's member that named one of its `reactivityKeys` and has not yet
   * been answered by this read; each is dropped from this read's list once it answered with it, and stays for every
   * other read that has not. A read that is not under a command's keys is not made to wait for it. A read refused for
   * want of a member is asked again as the page's member (`readAsPageMember`).
   */
  readonly queried: {
    (
      options: QueriedOptions
    ): <A, E>(
      self: (client: Client, get: Atom.AtomContext, atLeast: ReadonlyArray<Commit>) => Effect.Effect<A, E>
    ) => Queried<A, E>
    <A, E>(
      self: (client: Client, get: Atom.AtomContext, atLeast: ReadonlyArray<Commit>) => Effect.Effect<A, E>,
      options: QueriedOptions
    ): Queried<A, E>
  }
  /**
   * One key of a view, followed: `self` opens the view's `watch` for the key (`(api, key) => api.Allowance.watch(key)`),
   * which sends the key's state with its cursor first and then every change, and resumes after the last one by itself
   * when its socket drops or the server judges it again. Called once per view, at module level; the atom per key is
   * then made once. It is one member's: `client` is the one `LiveReads` made for that member, and the moment the page's
   * member changes (another member, another organization, nobody) the watch is closed, looked at or not, and the new
   * member's starts from nothing (waiting, with no state). For the same member, a watch nobody looks at is kept open
   * for `keepUnwatched` from when the screen left it, so a return shows its state at once; then it is closed, and
   * `forgetReads` closes every one, shown or not, and opens none: a screen showing one waits until the page's member
   * changes or it is refreshed. Refreshing it opens the watch again. A watch that ended in a failure that may pass
   * (`liveReadMayPass`: the library's protocol gave up reconnecting, or the read was behind) is opened again by itself
   * while a screen shows it: when the browser is online, when the server answers anything else, and every half
   * minute (`askedAgainWhenBack`). A session refusal asks who is signed in and reopens the watch once if the same
   * member returns. Other refusals end the watch.
   */
  readonly watched: <K, A, E>(self: (client: Client, key: K) => Stream.Stream<A, E>) => (key: K) => Watched<A, E>
  /**
   * One view followed as `watched` follows it, with each press still on its way shown on top (`Predicting`), and its
   * `events` followed beside it to see each press settled. Called once per view, at module level.
   */
  readonly predicted: <K, S, Ev, Env, E, E2>(
    read: PredictedRead<Client, K, S, Ev, Env, E, E2>
  ) => Predicting<K, S, Ev, Env, E>
}

/** One press's change on the key it is about, until the server settles it. */
interface Pending<S> {
  readonly commandId: string
  readonly member: string
  /** How many events it predicted: the key's version moves on by as many for a press made after it. */
  readonly events: number
  readonly apply: (state: S | null) => S | null
  /** What the server committed for it, once it has answered: none before. */
  readonly committed: ReadonlyArray<Commit>
  readonly eventSeq: O.Option<number>
}

/** One key as `Reactivity` files it: as text when it is a string, a number, a bigint or a boolean, else its hash. */
const hashOfKey = (key: unknown): string | number =>
  P.isString(key) || P.isNumber(key) || P.isBigInt(key) || P.isBoolean(key) ? String(key) : Hash.hash(key)

/**
 * Every name `Reactivity` files a list of keys under (effect/reactivity/Reactivity.ts, `keysToHashes`): each key of a
 * list; a record's every name, and each of its ids under its name.
 */
const hashesOf = (keys: Reactivity.KeysInput): HashSet.HashSet<string | number> =>
  A.isArray<Reactivity.KeysInput>(keys)
    ? HashSet.fromIterable(A.map(keys, hashOfKey))
    : HashSet.fromIterable(
        A.flatMap(R.toEntries(keys), ([name, ids]) => [name, ...A.map(ids, (id) => `${name}:${hashOfKey(id)}`)])
      )

/**
 * Whether a write under `written` is one a read under `read` shows: some key of the two is the same, as the tab's
 * `invalidate` would ask that read again.
 */
const concerns: {
  (written: Reactivity.KeysInput): (read: Reactivity.KeysInput) => boolean
  (read: Reactivity.KeysInput, written: Reactivity.KeysInput): boolean
} = dual(2, (read: Reactivity.KeysInput, written: Reactivity.KeysInput): boolean => {
  const writes = hashesOf(written)
  return HashSet.some(hashesOf(read), (key) => HashSet.has(writes, key))
})

/** Numbers each receipt kept, so a read can say which it has answered with. */
let receiptsKept = 0

/** Its node lives until the registry clears its table, independently of any one command. */
const commandRegistry = Atom.make(true).pipe(Atom.keepAlive)

/**
 * The HTTP kit's atoms and a model's command, read, watch and predicted view, for the key of one model's client, run
 * on `apiRuntime`. A web package calls it once, at module level, with the client's key the app's layer provides
 * (`SomeApi.Client`) and how a member's live reads reach the model (`LiveReads`). That layer gives the model's
 * protocol the kit's `modelHttpClient` (`@inventory/client/Http.browser`), so a 503, a 502 or a 429 from the edge fails as its
 * status, which a command sends again, and not as an unreadable answer.
 */
export const makeModelAtoms: {
  <Id, R>(live: LiveReads<Id, R>): <Client>(tag: Context.Key<Id, Client>) => ModelAtoms<Id, Client>
  <Id, Client, R>(tag: Context.Key<Id, Client>, live: LiveReads<Id, R>): ModelAtoms<Id, Client>
} = dual(2, <Id, Client, R>(tag: Context.Key<Id, Client>, live: LiveReads<Id, R>): ModelAtoms<Id, Client> => {
  const api = makeApiAtoms(tag)
  const client = Effect.service(tag)
  // The receipts of the page's member's commands, in the page's registry: another member starts with none.
  const owed = keptOfMember((): ReadonlyArray<Owed> => [])
  /** Keeps a command's receipt for the reads under `keys`, dropping those old enough for no read to wait on. */
  const keepReceipt: {
    (kept: {
      readonly keys: Reactivity.KeysInput
      readonly answer: unknown
      readonly at: DateTime.Utc
    }): (registry: AtomRegistry.AtomRegistry) => void
    (
      registry: AtomRegistry.AtomRegistry,
      kept: { readonly keys: Reactivity.KeysInput; readonly answer: unknown; readonly at: DateTime.Utc }
    ): void
  } = dual(
    2,
    (
      registry: AtomRegistry.AtomRegistry,
      kept: { readonly keys: Reactivity.KeysInput; readonly answer: unknown; readonly at: DateTime.Utc }
    ): void => {
      const { keys, answer, at } = kept
      if (!S.is(Committed)(answer)) return
      const receipts = A.map(answer.commits, (receipt) => {
        receiptsKept += 1
        return Owed.make({ id: receiptsKept, keys, receipt, at })
      })
      registry.update(owed, (now) =>
        A.appendAll(
          A.filter(now, (one) => Duration.isLessThan(DateTime.distance(one.at, at), keepUnwatched)),
          receipts
        )
      )
    }
  )
  const command = <Input>() =>
    dual<
      (
        options: CommandOptions<Input>
      ) => <A, E>(
        self: (client: Client, input: Input, sent: Sent) => Effect.Effect<A, E>
      ) => Atom.AtomResultFn<Input, A, E | NotSentElsewhere>,
      <A, E>(
        self: (client: Client, input: Input, sent: Sent) => Effect.Effect<A, E>,
        options: CommandOptions<Input>
      ) => Atom.AtomResultFn<Input, A, E | NotSentElsewhere>
    >(
      2,
      <A, E>(
        self: (client: Client, input: Input, sent: Sent) => Effect.Effect<A, E>,
        options: CommandOptions<Input>
      ): Atom.AtomResultFn<Input, A, E | NotSentElsewhere> =>
        apiRuntime.fn<Input>()(
          (input) =>
            Effect.flatMap(
              Effect.all([Effect.service(AtomRegistry.AtomRegistry), DateTime.now], { concurrency: 1 }),
              ([registry, now]) => {
                // The id is made here, once per press, outside what `send` sends again.
                const sent = Sent.make({ commandId: newRequestId() })
                // Shown at once: the screen changes the moment the person acts.
                O.map(options.shows, (shows) => {
                  registry.get(commandRegistry)
                  shows.put(registry, input, { sent, now })
                })
                // Refused for want of a member, sent again as the page's member or not at all (`sentAsPageMember`).
                return api
                  .send((c) => sentAsPageMember(self(c, input, sent)))
                  .pipe(
                    Effect.tap((answer) =>
                      Effect.flatMap(DateTime.now, (at) =>
                        Effect.sync(() =>
                          O.map(options.reactivityKeys, (keys) => {
                            keepReceipt(registry, { keys, answer, at })
                            invalidate(keys)
                          })
                        )
                      )
                    ),
                    Effect.onExit((exit) =>
                      Effect.sync(() => {
                        if (!registry.getNodes().has(commandRegistry)) return
                        O.map(options.shows, (shows) => shows.answered(registry, input, sent, exit))
                      })
                    )
                  )
              }
            ),
          { concurrent: true }
        )
    )
  const queried = dual<
    (
      options: QueriedOptions
    ) => <A, E>(
      self: (client: Client, get: Atom.AtomContext, atLeast: ReadonlyArray<Commit>) => Effect.Effect<A, E>
    ) => Queried<A, E>,
    <A, E>(
      self: (client: Client, get: Atom.AtomContext, atLeast: ReadonlyArray<Commit>) => Effect.Effect<A, E>,
      options: QueriedOptions
    ) => Queried<A, E>
  >(
    2,
    <A, E>(
      self: (client: Client, get: Atom.AtomContext, atLeast: ReadonlyArray<Commit>) => Effect.Effect<A, E>,
      options: QueriedOptions
    ): Queried<A, E> => {
      // The receipts this read has answered with, in each registry.
      const answered = Atom.make(HashSet.empty<number>()).pipe(Atom.keepAlive)
      const stillOwed = (registry: AtomRegistry.AtomRegistry): ReadonlyArray<Owed> => {
        const done = registry.get(answered)
        return A.filter(
          registry.get(owed),
          (one) => !HashSet.has(done, one.id) && concerns(options.reactivityKeys, one.keys)
        )
      }
      const read = api.query(
        (c, get) => {
          const registry = get.registry
          const waits = stillOwed(registry)
          // A read refused for want of a member is asked again as the page's member (`readAsPageMember`).
          return readAsPageMember(
            self(
              c,
              get,
              A.map(waits, (one) => one.receipt)
            )
          ).pipe(
            Effect.tap(() =>
              Effect.sync(() =>
                later(registry, () => {
                  if (!registry.getNodes().has(answered)) return
                  const live = HashSet.fromIterable(A.map(registry.get(owed), (one) => one.id))
                  const consumed = HashSet.fromIterable(A.map(waits, (one) => one.id))
                  registry.update(answered, (done) => HashSet.intersection(HashSet.union(done, consumed), live))
                })
              )
            )
          )
        },
        { reactivityKeys: O.some(options.reactivityKeys), keep: options.keep }
      )
      const back = askedAgainWhenBack({
        read,
        askAgain: (registry) => registry.refresh(read),
        mayPass: liveReadMayPass
      })
      return Object.assign(read, {
        receiptsOf: (registry: AtomRegistry.AtomRegistry) => A.map(stillOwed(registry), (one) => one.receipt),
        back
      })
    }
  )
  const watched = <K, A, E>(
    self: (client: Client, key: K) => Stream.Stream<A, E, AtomRegistry.AtomRegistry>
  ): ((key: K) => Watched<A, E>) =>
    perKey((key: K) =>
      watchOne((who) => {
        // Fresh, built for this read: without it the stream keeps the client the page's layer built, at the address
        // every member shares.
        const reading = Stream.unwrap(Effect.map(client, (c) => self(c, key))).pipe(
          Stream.provide(Layer.fresh(live.liveClient(who)))
        )
        return reading.pipe(
          Stream.catchIf(S.is(NotSignedIn), (refused) =>
            Stream.unwrap(
              Effect.gen(function* () {
                yield* refusedForWantOfAMember(refused)
                const registry = yield* Effect.serviceOption(AtomRegistry.AtomRegistry)
                const openedFor = keyOfMember(who)
                if (O.isNone(registry) || Str.isEmpty(openedFor)) return Stream.fail(refused)
                yield* Effect.yieldNow
                yield* onceSignedInKnown(registry.value)
                return registry.value.get(memberKey) === openedFor ? reading : Stream.fail(refused)
              })
            )
          )
        )
      })
    )
  const predicted = <K, S, Ev, Env, E, E2>(
    view: PredictedRead<Client, K, S, Ev, Env, E, E2>
  ): Predicting<K, S, Ev, Env, E> => {
    const base = watched(view.watch)
    // The presses on their way, per key, in each registry: another page's are never here.
    const changes = perKey((_key: K) => Atom.make<ReadonlyArray<Pending<S>>>([]).pipe(Atom.keepAlive))
    const seen = watched((c: Client, key: K) =>
      view.events(c, key).pipe(
        Stream.map(readFrameOf),
        Stream.tap(
          ReadFrame.match({
            Entry: ({ commandId, seq }) =>
              Effect.map(AtomRegistry.AtomRegistry, (registry) => {
                const presses = changes(key)
                if (!registry.getNodes().has(presses)) return
                const pending = registry.get(presses)
                if (!A.some(pending, (change) => change.commandId === commandId)) return
                registry.set(
                  presses,
                  A.map(pending, (change) =>
                    change.commandId === commandId ? { ...change, eventSeq: O.some(seq) } : change
                  )
                )
              }),
            CaughtUp: () => Effect.void
          })
        ),
        Stream.as(undefined)
      )
    )
    const takeOff: {
      (key: K, commandIds: ReadonlyArray<string>): (registry: AtomRegistry.AtomRegistry) => void
      (registry: AtomRegistry.AtomRegistry, key: K, commandIds: ReadonlyArray<string>): void
    } = dual(3, (registry: AtomRegistry.AtomRegistry, key: K, commandIds: ReadonlyArray<string>): void =>
      registry.update(
        changes(key),
        A.filter((change) => !A.contains(commandIds, change.commandId))
      )
    )
    // The page's member's presses still shown: a press is settled once the key's entries carry its command id and the
    // snapshot shown has reached that entry, or once the snapshot has applied what the press committed (a press the
    // server recorded nothing for makes no entry), so the screen never steps back to what it held before the press.
    const live = perKey((key: K) =>
      Atom.readable((get): ReadonlyArray<Pending<S>> => {
        const snapshot = AsyncResult.value(get(base(key)))
        get.mount(seen(key))
        const member = get(memberKey)
        const position = O.flatMap(snapshot, (shown) => O.fromNullOr(shown.position))
        const settled = (change: Pending<S>): boolean =>
          O.exists(change.eventSeq, (seq) => O.exists(snapshot, (shown) => shown.cursor >= seq)) ||
          O.exists(position, (at) => A.some(change.committed, (commit) => Commit.coveredBy(commit, at)))
        const mine = A.filter(get(changes(key)), (change) => change.member === member)
        const [done, pending] = A.partition(mine, (change) =>
          settled(change) ? Result.succeed(change) : Result.fail(change)
        )
        if (A.isReadonlyArrayNonEmpty(done)) {
          const registry = get.registry
          later(registry, () => {
            if (!registry.getNodes().has(changes(key))) return
            takeOff(
              registry,
              key,
              A.map(done, (change) => change.commandId)
            )
          })
        }
        return pending
      })
    )
    const shown = perKey((key: K): Watched<Snapshot<S>, E> =>
      Atom.readable(
        (get) => {
          const pending = get(live(key))
          const value = get(base(key))
          if (A.isReadonlyArrayEmpty(pending)) return value
          return value.pipe(
            AsyncResult.map((snapshot): Snapshot<S> => ({
              ...snapshot,
              state: A.reduce(pending, snapshot.state, (now, change) => change.apply(now))
            })),
            AsyncResult.waiting
          )
        },
        (refresh) => refresh(base(key))
      )
    )
    const pending = perKey((key: K) =>
      Atom.map(
        live(key),
        A.map((change) => change.commandId)
      )
    )
    /** A change made at the press, from what the key shows then: none when the screen holds no state of it. */
    const putOn: {
      (
        key: K,
        made: (
          snapshot: Snapshot<S>,
          version: number
        ) => O.Option<Omit<Pending<S>, "member" | "committed" | "eventSeq">>
      ): (registry: AtomRegistry.AtomRegistry) => void
      (
        registry: AtomRegistry.AtomRegistry,
        key: K,
        made: (
          snapshot: Snapshot<S>,
          version: number
        ) => O.Option<Omit<Pending<S>, "member" | "committed" | "eventSeq">>
      ): void
    } = dual(
      3,
      (
        registry: AtomRegistry.AtomRegistry,
        key: K,
        made: (
          snapshot: Snapshot<S>,
          version: number
        ) => O.Option<Omit<Pending<S>, "member" | "committed" | "eventSeq">>
      ): void => {
        // Only a key the screen holds is read: reading one it does not would open its watch for nothing.
        if (!registry.getNodes().has(shown(key))) return
        O.map(
          O.flatMap(AsyncResult.value(registry.get(shown(key))), (snapshot) =>
            made(snapshot, snapshot.cursor + A.reduce(registry.get(live(key)), 0, (sum, change) => sum + change.events))
          ),
          (change) =>
            registry.update(
              changes(key),
              A.append({ ...change, member: registry.get(memberKey), committed: [], eventSeq: O.none() })
            )
        )
      }
    )
    const answeredOf = <Input>(keyOf: (input: Input) => K): PendingChange<Input>["answered"] =>
      dual(
        4,
        (registry: AtomRegistry.AtomRegistry, input: Input, sent: Sent, exit: Exit.Exit<unknown, unknown>): void => {
          // Refused, or failed on its way: taken back at once, while any other press still on its way keeps showing.
          if (Exit.isFailure(exit)) return takeOff(registry, keyOf(input), [sent.commandId])
          // Taken: what it committed, so a press the server recorded nothing for is settled once the view has applied
          // its stream's version.
          O.map(O.liftPredicate(exit.value, S.is(Committed)), (receipt) =>
            registry.update(
              changes(keyOf(input)),
              A.map((change) =>
                change.commandId === sent.commandId ? { ...change, committed: receipt.commits } : change
              )
            )
          )
        }
      )
    return {
      shown,
      pending,
      predicted: <Input>(spec: {
        readonly key: (input: Input) => K
        readonly predict: {
          (input: Input, at: PredictAt): (state: S | null) => Prediction<Ev, Env>
          (state: S | null, input: Input, at: PredictAt): Prediction<Ev, Env>
        }
      }): PendingChange<Input> => ({
        put: dual(
          3,
          (
            registry: AtomRegistry.AtomRegistry,
            input: Input,
            { sent, now }: { readonly sent: Sent; readonly now: DateTime.Utc }
          ): void =>
            putOn(registry, spec.key(input), (snapshot, version) => {
              const prediction = spec.predict(
                snapshot.state,
                input,
                PredictAt.make({
                  now,
                  version,
                  commandId: sent.commandId,
                  member: registry.get(memberAtom)
                })
              )
              return Match.valueTags(prediction, {
                Accepted: ({ events, envelopes }) => {
                  const key = spec.key(input)
                  const steps = A.zip(events, envelopes)
                  return O.some({
                    commandId: sent.commandId,
                    events: events.length,
                    apply: (state: S | null) =>
                      A.reduce(steps, state, (now, [event, envelope]) => view.fold(key, now, event, envelope))
                  })
                },
                Rejected: O.none,
                Unpredictable: O.none
              })
            })
        ),
        answered: answeredOf(spec.key)
      }),
      byHand: <Input>(spec: {
        readonly key: (input: Input) => K
        readonly apply: { (input: Input): (state: S | null) => S | null; (state: S | null, input: Input): S | null }
      }): PendingChange<Input> => ({
        put: dual(
          3,
          (
            registry: AtomRegistry.AtomRegistry,
            input: Input,
            { sent }: { readonly sent: Sent; readonly now: DateTime.Utc }
          ): void =>
            putOn(registry, spec.key(input), () =>
              O.some({ commandId: sent.commandId, events: 0, apply: (state: S | null) => spec.apply(state, input) })
            )
        ),
        answered: answeredOf(spec.key)
      })
    }
  }
  // A read of the model refused for want of a member is asked again as the page's member (`readAsPageMember`).
  const query = dual<
    (
      options: QueryOptions
    ) => <A, E>(self: (client: Client, get: Atom.AtomContext) => Effect.Effect<A, E>) => Query<A, E>,
    <A, E>(self: (client: Client, get: Atom.AtomContext) => Effect.Effect<A, E>, options: QueryOptions) => Query<A, E>
  >(2, <A, E>(self: (client: Client, get: Atom.AtomContext) => Effect.Effect<A, E>, options: QueryOptions) =>
    api.query((c, get) => readAsPageMember(self(c, get)), options)
  )
  return { ...api, query, command, queried, watched, predicted }
})

/**
 * Whether a live read that ended in `error` may be opened again with a different answer: any failure of the RPC
 * client (its last reconnect failed, a socket, an HTTP failure under it, the edge's status), and a read that was
 * behind. The protocol has already reconnected it for about 21 seconds (node_modules/@alchemy.run/domain/src/Api.ts,
 * `protocolWebSocket`: eight tries in a row, 200 ms doubling to 5 s), so this is the longer drop. Session
 * re-confirmation is handled by the watch before this policy sees a failure.
 */
export const liveReadMayPass = (error: unknown): boolean =>
  S.is(RpcClientError.RpcClientError)(error) || S.is(ConsistencyTimeout)(error)

/**
 * One key's watch, per member: each member's is an atom over the stream, made on first use and held with an ordinary
 * reference; what a screen reads follows the member who is signed in now and the pushes of that member's stream. A
 * member's atom is let go by the registry as soon as nothing reads or holds it (no idle time of its own), which closes
 * its stream: the screen stops reading it when the member changes, and its hold ends then too (`makeHolds`). A
 * member's atom is forgotten whenever nothing holds it any more, so a later look opens a new one for the member as
 * the page knows them then. `forgetReads` forgets every member's, and a screen that still shows this key lets go of
 * the watch it followed, which closes it, and opens none: it shows nothing (waiting) until the page's member changes
 * or the key is refreshed, so no watch is opened again for the person the page is leaving.
 */
const watchOne = <A, E, R>(
  open: (who: O.Option<Member>) => Stream.Stream<A, E, R | AtomRegistry.AtomRegistry>
): Watched<A, E> => {
  // Each member's watch, and what opens it again after a failure that may pass, made with it.
  const perMember = MutableHashMap.empty<string, { readonly read: Watched<A, E>; readonly back: Atom.Atom<void> }>()
  // How each screen that shows this key now is told that `forgetReads` let go of its watch.
  const showing = MutableHashSet.empty<() => void>()
  // In each registry, whether `forgetReads` let go of the watch a screen showed: until the member changes or the key
  // is refreshed (which reads it again as false), the screen opens no watch.
  const forgotten = Atom.make(false)
  const holds = makeHolds({
    forget: () => {
      MutableHashMap.clear(perMember)
      const told = A.fromIterable(showing)
      MutableHashSet.clear(showing)
      for (const forgetShown of told) forgetShown()
    },
    leave: (member) => MutableHashMap.remove(perMember, member),
    members: () => perMember.pipe(MutableHashMap.keys, A.fromIterable)
  })
  const forMember: {
    (who: O.Option<Member>): (member: string) => { readonly read: Watched<A, E>; readonly back: Atom.Atom<void> }
    (member: string, who: O.Option<Member>): { readonly read: Watched<A, E>; readonly back: Atom.Atom<void> }
  } = dual(
    2,
    (member: string, who: O.Option<Member>): { readonly read: Watched<A, E>; readonly back: Atom.Atom<void> } =>
      O.match(MutableHashMap.get(perMember, member), {
        onSome: (made) => made,
        onNone: () => {
          const read: Watched<A, E> = apiRuntime.atom(open(who)).pipe(Atom.setIdleTTL(Duration.zero))
          const back = askedAgainWhenBack({
            read,
            askAgain: (registry) => registry.refresh(read),
            mayPass: liveReadMayPass
          })
          const made = { read, back }
          MutableHashMap.set(perMember, member, made)
          return made
        }
      })
  )
  // The member it last read for, so a refresh of this atom reaches the watch it shows.
  let shown = { member: "", who: O.none<Member>() }
  return Atom.readable(
    (get) => {
      if (get(forgotten)) {
        // Let go by `forgetReads`: nothing is opened, not even for the same member, until the page's member changes.
        get.subscribe(memberKey, () => get.set(forgotten, false))
        return AsyncResult.initial()
      }
      const member = get(memberKey)
      const who = get.once(memberAtom)
      shown = { member, who }
      const { read, back } = forMember(member, who)
      // When this is let go (the screen left, or the member changed), it is kept for the same member and let go for
      // another, unless `forgetReads` or a change of member let it go meanwhile: then nothing is.
      get.addFinalizer(() => {
        if (!O.exists(MutableHashMap.get(perMember, member), (now) => now.read === read)) return
        if (get.registry.getNodes().has(read)) holds.left(get.registry, member, read)
        else MutableHashMap.remove(perMember, member)
      })
      get.subscribe(read, (value) => get.setSelf(value))
      // Opened again by itself after a failure that may pass, while this is shown.
      get.mount(back)
      const forgetShown = () => get.set(forgotten, true)
      MutableHashSet.add(showing, forgetShown)
      get.addFinalizer(() => MutableHashSet.remove(showing, forgetShown))
      // Looked at again: the hold an earlier leave took ends, now that the screen keeps it mounted.
      holds.looked(member)
      return get.once(read)
    },
    (refresh) => {
      // The watch it shows, if it has one: none after `forgetReads`, and a refresh then opens one for the member.
      const read = MutableHashMap.get(perMember, shown.member)
      refresh(forgotten)
      O.map(read, (made) => refresh(made.read))
    }
  )
}
