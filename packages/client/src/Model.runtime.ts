/**
 * The browser's seam to a model's Api (`@alchemy.run/domain`), with no model in it: a web package passes the key of the
 * client the app's layer provides (`UsageApi.Client`), as it passes its HTTP client's key to `makeApiAtoms`, and gets
 * back that kit's reads and writes over it plus what a model adds (`makeModelAtoms`). The rules this file protects: one
 * press is one command, with one command id made at the press and sent again unchanged on every resend of it, so a
 * resend after a lost answer is given the first receipt and decides nothing twice
 * (`CommandOptions.commandId`); a press shows the model's own prediction
 * of it at once (the aggregate's `predict`, folded by the view's `evolve`), never interrupts another, is taken back the
 * moment it is refused, and leaves the screen only when the view delivers the entry its command id made, so the screen
 * never steps back to what it held before; a read after a write waits for that write by its receipt (`atLeast`), the
 * receipts kept for the member who pressed and sent only to the reads under the keys the command names, each read
 * dropping one once it has answered with it. One watched key per member is tracked by `watchOne`.
 * `Sent` describes what a press sends, and `PredictAt` describes the input to its prediction.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Hash from "effect/Hash"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import type * as Reactivity from "effect/reactivity/Reactivity"

import { perKey } from "@beep/browser/PerKey"

import { NotSignedIn } from "@inventory/kernel/AccessError"
import type { MemberKey } from "@inventory/kernel/Member"
import { Member, sameMemberKey } from "@inventory/kernel/Member"

import type { ApiAtoms, Query, QueryOptions } from "./Api.runtime.ts"
import { apiRuntime, invalidate, keepUnwatched, later, makeApiAtoms } from "./Api.runtime.ts"
import { newRequestId } from "./Call.runtime.ts"
import { askedAgainWhenBack } from "./Connection.atoms.ts"
import type { Keeping } from "./Keeping.schema.ts"
import { keptOfMember, member as memberAtom, memberKey } from "./Member.atoms.ts"
import { keyOfMember } from "./Member.rules.ts"
import type { NotSentElsewhere } from "./Member.runtime.ts"
import {
  notSentElsewhere,
  onceSignedInKnown,
  readAsPageMember,
  refusedForWantOfAMember,
  sentAsPageMember
} from "./Member.runtime.ts"
import type { Watched } from "./Model.atoms.ts"
import { watchOne } from "./Model.atoms.ts"
import { liveReadMayPass } from "./Model.rules.ts"
import { PredictAt, Sent } from "./Model.schema.ts"
import { Owed } from "./Owed.schema.ts"
import type { Frame, PlacedFrame } from "./ReadFrame.schema.ts"
import { ReadFrame, placeOf, readFrameOf } from "./ReadFrame.schema.ts"
import { Commit, Committed } from "./Receipt.schema.ts"
import { isTransient } from "./SayError.rules.ts"

/**
 * A frame of a view key's `events`, as far as the kit reads it: an entry, with the id of the command that made it and
 * its `seq` (the library's `View.Entry`), or the marker that the history has been sent (`Read.CaughtUp`).
 *
 * @category models
 */
export type { Frame } from "./ReadFrame.schema.ts"

/**
 * A watched key's state as the screen reads it.
 *
 * @category models
 */
export type { Watched } from "./Model.atoms.ts"

/**
 * How a model's live reads reach it: `liveClient` is the client one member's live read is opened on (none: nobody is
 * signed in), made for that read alone when it opens and closed with it, never the page's client its commands go
 * through. The app builds it on its model's Api with the member's id in the socket's address, for example
 * `(member) => UsageApi.layerClientWebSocket(addressOf(member))`,
 * and what it needs besides (the HTTP client, the WebSocket constructor) comes from the app's layer (`provideApi`).
 * The library puts the read in the address's query (`?read=`), so the member's id goes in its path. The member never
 * changes for an open read: when the page's member changes the read is closed and another is opened.
 *
 * @category models
 */
export interface LiveReads<Id, R> {
  readonly liveClient: (member: O.Option<Member>) => Layer.Layer<Id, never, R>
}

/**
 * A view key's state and the cursor it is valid at, as its `watch` sends it (the library's `Read.ViewSnapshot`): `state`
 * is `null` for a key with nothing in it yet, `cursor` is the `seq` of the last entry the key had when it was read, and
 * `position` is the address of the last fact the key applied (the stream it was written to and its `seq` there, as a
 * command's receipt names its commit), `null` before it applied one.
 *
 * @category models
 */
export interface Snapshot<S> {
  readonly state: S | null
  readonly cursor: number
  readonly position: { readonly stream: string; readonly seq: number } | null
}

/**
 * An entry among a log's frames: the frames `F` that carry an envelope with the entry's place.
 *
 * @category models
 */
export type EntryOf<F> = Extract<F, { readonly envelope: { readonly seq: number } }> & {
  readonly envelope: { readonly seq: number }
}

/**
 * How a web package follows one log: the `events` of a stream, or of a view, for a key from a place on
 * (`(api, key, after) => api.ImportActs.events(key, { after })`), and the reducer that folds each entry into what the
 * screen shows, starting from `initial`.
 *
 * @category models
 */
export interface FollowedRead<Client, K, F extends PlacedFrame, S, E> {
  readonly events: {
    (key: K, after: number): (client: Client) => Stream.Stream<F, E>
    (client: Client, key: K, after: number): Stream.Stream<F, E>
  }
  readonly initial: S
  readonly fold: {
    (entry: EntryOf<F>): (state: S) => S
    (state: S, entry: EntryOf<F>): S
  }
}

/**
 * Where a log is followed from: a key, and the place of the last entry the screen already has (a query's rows are read
 * with theirs, and `Followed` gives its own), 0 for the whole log.
 *
 * @category models
 */
export interface FollowedFrom<K> {
  readonly key: K
  readonly after: number
}

/**
 * What a followed log shows: the entries after the place it was followed from, folded; whether the history has been
 * sent, so what follows is live; and the place of the last entry taken, which a later `FollowedFrom` goes on after.
 *
 * @category models
 */
export interface Followed<S> {
  readonly state: S
  readonly live: boolean
  readonly cursor: number
}

export type Prediction<Ev, Env> = Data.TaggedEnum<{
  readonly Accepted: { readonly events: ReadonlyArray<Ev>; readonly envelopes: ReadonlyArray<Env> }
  readonly Rejected: {}
  readonly Unpredictable: {}
}>

interface PredictionOfAny extends Data.TaggedEnum.WithGenerics<2> {
  readonly taggedEnum: Prediction<this["A"], this["B"]>
}

/**
 * The constructors, guards and matcher of `Prediction`.
 *
 * **Details**
 *
 * What a model says a command would do, decided on the screen (the library's `Aggregate.Prediction`, as
 * `<Aggregate>.predict` gives it): the events it would record, each with the envelope the server would stamp; or a
 * rejection; or that only the server can tell. Only `Accepted` changes what the screen shows; the command is sent
 * whatever it says, and the server decides.
 *
 * @category constructors
 */
export const Prediction = Data.taggedEnum<PredictionOfAny>()

/**
 * How one press changes what one view key shows until the server settles it, made from a `Predicting`
 * (`predicted` or `byHand`) and given to a command as its `shows`. Its parts are the command's to call.
 *
 * @category models
 */
export interface PendingChange<Input> {
  /** Puts the press's change on the key it is about, if the screen holds that key's state now. */
  readonly put: {
    /**
     * Data-last. Preparing a press without opening a watch.
     *
     * **Example** (Preparing a press without opening a watch)
     *
     * ```ts
     * import * as Context from "effect/Context"
     * import * as DateTime from "effect/DateTime"
     * import { dual } from "effect/Function"
     * import * as Layer from "effect/Layer"
     * import * as Stream from "effect/Stream"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { newRequestId } from "@inventory/client/Call.runtime"
     * import { makeModelAtoms, type PendingChange } from "@inventory/client/Model.runtime"
     * import { Sent } from "@inventory/client/Model.schema"
     *
     * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Model.runtime.1/Stock") {}
     * const model = makeModelAtoms(Stock, { liveClient: () => Layer.succeed(Stock, { count: 4 }) })
     * const view = model.predicted<string, number, never, never, never, never>({
     *   watch: dual(2, (_stock: typeof Stock.Service, _key: string) => Stream.empty),
     *   events: dual(3, (_stock: typeof Stock.Service, _key: string, _after: number) => Stream.empty),
     *   fold: dual(4, (_key: string, state: number | null, _event: never, _envelope: never) => state)
     * })
     * const change: PendingChange<number> = view.byHand({
     *   key: () => "bin",
     *   apply: dual(2, (_old: number | null, count: number) => count)
     * })
     * const registry = AtomRegistry.make()
     * const pressed = { sent: Sent.make({ commandId: newRequestId() }), now: DateTime.makeUnsafe(0) }
     *
     * change.put(5, pressed)(registry)
     * const opened = registry.getNodes().has(view.shown("bin"))
     * registry.dispose()
     * opened // => false
     * ```
     */
    (
      input: Input,
      pressed: { readonly sent: Sent; readonly now: DateTime.Utc }
    ): (registry: AtomRegistry.AtomRegistry) => void
    /**
     * Data-first. Skipping predictions for bins outside the screen.
     *
     * **Example** (Skipping predictions for bins outside the screen)
     *
     * ```ts
     * import * as Context from "effect/Context"
     * import * as DateTime from "effect/DateTime"
     * import { dual } from "effect/Function"
     * import * as Layer from "effect/Layer"
     * import * as Stream from "effect/Stream"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { newRequestId } from "@inventory/client/Call.runtime"
     * import { makeModelAtoms, type PendingChange } from "@inventory/client/Model.runtime"
     * import { Sent } from "@inventory/client/Model.schema"
     *
     * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Model.runtime.2/Stock") {}
     * const model = makeModelAtoms(Stock, { liveClient: () => Layer.succeed(Stock, { count: 4 }) })
     * const view = model.predicted<string, number, never, never, never, never>({
     *   watch: dual(2, (_stock: typeof Stock.Service, _key: string) => Stream.empty),
     *   events: dual(3, (_stock: typeof Stock.Service, _key: string, _after: number) => Stream.empty),
     *   fold: dual(4, (_key: string, state: number | null, _event: never, _envelope: never) => state)
     * })
     * const change: PendingChange<number> = view.byHand({
     *   key: () => "bin",
     *   apply: dual(2, (_old: number | null, count: number) => count)
     * })
     * const registry = AtomRegistry.make()
     * const pressed = { sent: Sent.make({ commandId: newRequestId() }), now: DateTime.makeUnsafe(0) }
     *
     * change.put(registry, 5, pressed)
     * const opened = registry.getNodes().has(view.shown("bin"))
     * registry.dispose()
     * opened // => false
     * ```
     */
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
 * a key (`(api, key) => api.ImportStatus.watch(key)`, `(api, key, after) => api.ImportStatus.events(key, { after })`), and the view's own
 * fold of one event (`(key, state, event, envelope) => ImportStatus.evolve(state, { name, event, source, envelope })`,
 * the library's static `View.evolve`), so a predicted event changes the screen as the server's view will.
 *
 * @category models
 */
export interface PredictedRead<Client, K, S, Ev, Env, E, E2> {
  readonly watch: {
    (key: K): (client: Client) => Stream.Stream<Snapshot<S>, E>
    (client: Client, key: K): Stream.Stream<Snapshot<S>, E>
  }
  /** The view's entries after a place, and every new one: the page asks for none it cannot have pressed. */
  readonly events: {
    (key: K, after: number): (client: Client) => Stream.Stream<Frame, E2>
    (client: Client, key: K, after: number): Stream.Stream<Frame, E2>
  }
  readonly fold: {
    (state: S | null, event: Ev, envelope: Env): (key: K) => S | null
    (key: K, state: S | null, event: Ev, envelope: Env): S | null
  }
}

/**
 * One view followed with the presses still on their way shown on top.
 *
 * @category models
 */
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

/**
 * How a model command behaves beyond its send.
 *
 * @category models
 */
export interface CommandOptions<Input> {
  /**
   * What it changes: the HTTP reads under these keys are asked again when it succeeds, and the model reads under them
   * (`queried`) wait for its receipt.
   */
  readonly reactivityKeys: O.Option<Reactivity.KeysInput>
  /** What the screen shows of a press until the server settles it, made by a `Predicting`. */
  readonly shows: O.Option<PendingChange<Input>>
}

/**
 * A model command's atom made from what it sends (`self`) and how it behaves (`CommandOptions`), in either order.
 *
 * @category models
 */
export interface ModelCommand<Client, Input> {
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
 * How a model's read behaves beyond its request.
 *
 * @category models
 */
export interface QueriedOptions {
  /** What it shows: a command that names one of these keys has its receipt waited for by this read. */
  readonly reactivityKeys: Reactivity.KeysInput
  /** How long it is kept while nobody looks (`Keeping`). */
  readonly keep: Keeping
}

/**
 * A model's read: the HTTP kit's `Query`, and what it still owes the writes it waits for.
 *
 * @category models
 */
export interface Queried<A, E> extends Query<A, E> {
  /** The receipts this read will send as `atLeast` the next time it is asked, oldest first. */
  readonly receiptsOf: (registry: AtomRegistry.AtomRegistry) => ReadonlyArray<Commit>
  /**
   * Asks it again by itself after a failure that may pass (`liveReadMayPass`: the transport, or the store still behind
   * the write it waited for, `ConsistencyTimeout`), while a screen mounts this (`askedAgainWhenBack`). True while an
   * answer that could not be read is about to be asked for once more.
   */
  readonly back: Atom.Atom<boolean>
}

/**
 * The atoms one web package makes against a model's client: the HTTP kit's, its `query` asking a read the model
 * refused for want of a member again as the page's member (`readAsPageMember`), and a model's command, read, watch,
 * followed log and predicted view.
 *
 * @category models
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
  readonly command: <Input>() => ModelCommand<Client, Input>
  /** Deliver an already identified press, keeping its receipt for each named read. */
  readonly sendCommand: <A, E>(press: {
    readonly commandId: Sent["commandId"]
    readonly reactivityKeys: Reactivity.KeysInput
    readonly send: (delivery: { readonly client: Client; readonly sent: Sent }) => Effect.Effect<A, E>
  }) => Effect.Effect<A, E | NotSentElsewhere, Id | AtomRegistry.AtomRegistry>
  /**
   * A model's query (or a view's or stream's read that takes `atLeast`), as the HTTP kit's `query` holds it, asked
   * with the receipts it owes: `self` passes `atLeast` on (`(api, get, atLeast) => api.ItemsPage(input, { atLeast })`).
   * It owes a receipt of every command of the page's member that named one of its `reactivityKeys` and has not yet
   * been answered by this read; each is dropped from this read's list once it answered with it, and stays for every
   * other read that has not. A read that is not under a command's keys is not made to wait for it. A read refused for
   * want of a member is asked again as the page's member (`readAsPageMember`).
   */
  readonly queried: {
    /**
     * Data-last. Choosing invalidation keys before naming the query.
     *
     * **Example** (Choosing invalidation keys before naming the query)
     *
     * ```ts
     * import * as Context from "effect/Context"
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { makeModelAtoms, type ModelAtoms } from "@inventory/client/Model.runtime"
     *
     * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Model.runtime.3/Stock") {}
     * const model: ModelAtoms<Stock, typeof Stock.Service> = makeModelAtoms(Stock, {
     *   liveClient: () => Layer.succeed(Stock, { count: 4 })
     * })
     * const options = { keep: "Unwatched", reactivityKeys: ["stock"] } as const
     * const registry = AtomRegistry.make()
     *
     * const read = model.queried(options)((stock) => Effect.succeed(stock.count))
     * const owed = read.receiptsOf(registry)
     * registry.dispose()
     * owed // => []
     * ```
     */
    (
      options: QueriedOptions
    ): <A, E>(
      self: (client: Client, get: Atom.AtomContext, atLeast: ReadonlyArray<Commit>) => Effect.Effect<A, E>
    ) => Queried<A, E>
    /**
     * Data-first. Starting a read before any writes are owed.
     *
     * **Example** (Starting a read before any writes are owed)
     *
     * ```ts
     * import * as Context from "effect/Context"
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as AtomRegistry from "effect/reactivity/AtomRegistry"
     * import { makeModelAtoms, type ModelAtoms } from "@inventory/client/Model.runtime"
     *
     * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Model.runtime.4/Stock") {}
     * const model: ModelAtoms<Stock, typeof Stock.Service> = makeModelAtoms(Stock, {
     *   liveClient: () => Layer.succeed(Stock, { count: 4 })
     * })
     * const options = { keep: "Unwatched", reactivityKeys: ["stock"] } as const
     * const registry = AtomRegistry.make()
     *
     * const read = model.queried((stock) => Effect.succeed(stock.count), options)
     * const owed = read.receiptsOf(registry)
     * registry.dispose()
     * owed // => []
     * ```
     */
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
   * A log followed from a place on: each entry after it is folded once, history first and then every new one
   * (`Followed`). Called once per log, at module level; the atom per key and place is then made once, and is one
   * member's, kept, closed and opened again as `watched` says. Opened again for the same member while the page still
   * holds it (a refresh, a connection that came back), it goes on after the last entry it folded; for another member,
   * or once let go, it starts at its place again. A screen that kept the `cursor` follows from there and is sent no
   * entry it had.
   */
  readonly followed: <K, F extends PlacedFrame, S, E>(
    read: FollowedRead<Client, K, F, S, E>
  ) => (from: FollowedFrom<K>) => Watched<Followed<S>, E>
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
  readonly member: O.Option<MemberKey>
  /** How many events it predicted: the key's version moves on by as many for a press made after it. */
  readonly events: number
  /** The place of the snapshot it was pressed on: the entry it makes comes after it. */
  readonly pressedAt: number
  readonly apply: (state: S | null) => S | null
  /** What the server committed for it, once it has answered: none before. */
  readonly committed: ReadonlyArray<Commit>
  readonly eventSeq: O.Option<number>
}

/** Whether a log's frame is an entry, not the marker that its history has been sent. */
const isEntry = <F extends PlacedFrame>(frame: F): frame is EntryOf<F> => "envelope" in frame

/** One key as `Reactivity` files it: as text when it is a string, a number, a bigint or a boolean, else its hash. */
const hashOfKey = (key: unknown): string | number =>
  P.isString(key) || P.isNumber(key) || P.isBigInt(key) || P.isBoolean(key) ? String(key) : Hash.hash(key)

/**
 * Every name `Reactivity` files a list of keys under with `keysToHashes`: each key of a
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
 *
 * @category constructors
 */
export const makeModelAtoms: {
  /**
   * Data-last. Keeping watches for different bins independent.
   *
   * **Example** (Keeping watches for different bins independent)
   *
   * ```ts
   * import * as Context from "effect/Context"
   * import * as Layer from "effect/Layer"
   * import * as Stream from "effect/Stream"
   * import { makeModelAtoms } from "@inventory/client/Model.runtime"
   *
   * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Model.runtime.5/Stock") {}
   * const live = { liveClient: () => Layer.succeed(Stock, { count: 7 }) }
   *
   * const model = makeModelAtoms(live)(Stock)
   * const byBin = model.watched((stock, bin: string) => Stream.succeed({ bin, count: stock.count }))
   * Object.is(byBin("A"), byBin("B")) // => false
   * ```
   */
  <Id, R>(live: LiveReads<Id, R>): <Client>(tag: Context.Key<Id, Client>) => ModelAtoms<Id, Client>
  /**
   * Data-first. Sharing one watch for repeated reads of the same bin.
   *
   * **Example** (Sharing one watch for repeated reads of the same bin)
   *
   * ```ts
   * import * as Context from "effect/Context"
   * import * as Layer from "effect/Layer"
   * import * as Stream from "effect/Stream"
   * import { makeModelAtoms } from "@inventory/client/Model.runtime"
   *
   * class Stock extends Context.Service<Stock, { readonly count: number }>()("@inventory/client/test/doc-examples/Model.runtime.6/Stock") {}
   * const live = { liveClient: () => Layer.succeed(Stock, { count: 7 }) }
   *
   * const model = makeModelAtoms(Stock, live)
   * const byBin = model.watched((stock, bin: string) => Stream.succeed({ bin, count: stock.count }))
   * Object.is(byBin("A"), byBin("A")) // => true
   * ```
   */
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
      if (!Committed.is(answer)) return
      const receipts = A.map(answer.commits, (receipt) => {
        receiptsKept += 1
        return Owed.make({ id: receiptsKept, keys, receipt, at })
      })
      registry.update(owed, (now) =>
        A.appendAll(
          A.filter(now, (one) => one.at.pipe(DateTime.distance(at), Duration.isLessThan(keepUnwatched))),
          receipts
        )
      )
    }
  )
  // An optimistic writer owns its refresh. Record the receipt before handing back the answer so
  // it can refresh the changed read once and invalidate its other keys independently.
  const deliver = <A, E>(press: {
    readonly registry: AtomRegistry.AtomRegistry
    readonly sent: Sent
    readonly keys: O.Option<Reactivity.KeysInput>
    readonly send: (delivery: { readonly client: Client; readonly sent: Sent }) => Effect.Effect<A, E>
    readonly optimistic: boolean
  }): Effect.Effect<A, E | NotSentElsewhere, Id> => {
    const { registry, sent, keys, optimistic } = press
    const pressedAs = registry.get(memberKey)
    const here = () => sameMemberKey(registry.get(memberKey), pressedAs)
    const request = api.send((client): Effect.Effect<A, E | NotSentElsewhere> =>
      here() ? sentAsPageMember(press.send({ client, sent })) : Effect.fail(notSentElsewhere())
    )
    const answered = optimistic
      ? request.pipe(Effect.retry({ while: isTransient, schedule: Schedule.spaced("2 seconds") }))
      : request
    return answered.pipe(
      Effect.tap((answer) =>
        Effect.map(DateTime.now, (at) => {
          if (!here() || O.isNone(keys)) return
          keepReceipt(registry, { keys: keys.value, answer, at })
          if (!optimistic) invalidate(keys.value)
        })
      )
    )
  }
  const sendCommand: ModelAtoms<Id, Client>["sendCommand"] = (press) =>
    Effect.flatMap(AtomRegistry.AtomRegistry, (registry) =>
      deliver({
        registry,
        sent: Sent.make({ commandId: press.commandId }),
        keys: O.some(press.reactivityKeys),
        send: press.send,
        optimistic: true
      })
    )
  const command = <Input>() =>
    dual<
      ModelCommand<Client, Input>,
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
                return deliver({
                  registry,
                  sent,
                  keys: options.reactivityKeys,
                  send: ({ client, sent: held }) => self(client, input, held),
                  optimistic: false
                }).pipe(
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
    ModelAtoms<Id, Client>["queried"],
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
    self: (client: Client, key: K, last: () => O.Option<A>) => Stream.Stream<A, E, AtomRegistry.AtomRegistry>
  ): ((key: K) => Watched<A, E>) =>
    perKey((key: K) =>
      watchOne((who, last) => {
        // Fresh, built for this read: without it the stream keeps the client the page's layer built, at the address
        // every member shares.
        const reading = client.pipe(
          Effect.map((c) => self(c, key, last)),
          Stream.unwrap,
          Stream.provide(Layer.fresh(live.liveClient(who)))
        )
        return reading.pipe(
          Stream.catchIf(NotSignedIn.is, (refused) =>
            Stream.unwrap(
              Effect.gen(function* () {
                yield* refusedForWantOfAMember(refused)
                const registry = yield* Effect.serviceOption(AtomRegistry.AtomRegistry)
                const openedFor = keyOfMember(who)
                if (O.isNone(registry) || O.isNone(openedFor)) return Stream.fail(refused)
                yield* Effect.yieldNow
                yield* onceSignedInKnown(registry.value)
                return O.contains(registry.value.get(memberKey), openedFor.value) ? reading : Stream.fail(refused)
              })
            )
          )
        )
      })
    )
  const followed = <K, F extends PlacedFrame, S, E>(
    read: FollowedRead<Client, K, F, S, E>
  ): ((from: FollowedFrom<K>) => Watched<Followed<S>, E>) =>
    watched((c: Client, from: FollowedFrom<K>, last: () => O.Option<Followed<S>>) => {
      const start = O.match(last(), {
        onNone: (): Followed<S> => ({ state: read.initial, live: false, cursor: from.after }),
        // Behind until the entries it missed have been sent.
        onSome: (before): Followed<S> => ({ ...before, live: false })
      })
      return read.events(c, from.key, start.cursor).pipe(
        Stream.mapAccum(
          () => start,
          (now: Followed<S>, frame: F): readonly [Followed<S>, ReadonlyArray<Followed<S>>] => {
            const next: Followed<S> = isEntry(frame)
              ? { state: read.fold(now.state, frame), live: now.live, cursor: placeOf(frame) }
              : { state: now.state, live: true, cursor: placeOf(frame) }
            return [next, [next]]
          }
        )
      )
    })
  const predicted = <K, S, Ev, Env, E, E2>(
    view: PredictedRead<Client, K, S, Ev, Env, E, E2>
  ): Predicting<K, S, Ev, Env, E> => {
    const base = watched(view.watch)
    // The presses on their way, per key, in each registry: another page's are never here.
    const changes = perKey((_key: K) => Atom.make<ReadonlyArray<Pending<S>>>([]).pipe(Atom.keepAlive))
    // Where the entries of the presses still looked for begin: the place shown now, or that of the earliest such press
    // when the entries are opened again and the snapshot has moved on past it. An import can hold thousands of entries
    // before it, and the server sends the first frame only after all it was asked for.
    const lookedForAfter: {
      (key: K): (registry: AtomRegistry.AtomRegistry) => number
      (registry: AtomRegistry.AtomRegistry, key: K): number
    } = dual(2, (registry: AtomRegistry.AtomRegistry, key: K): number =>
      A.reduce(
        A.filter(registry.get(changes(key)), (change) => O.isNone(change.eventSeq)),
        registry.get(base(key)).pipe(AsyncResult.value, O.match({ onNone: () => 0, onSome: ({ cursor }) => cursor })),
        (earliest, change) => Math.min(earliest, change.pressedAt)
      )
    )
    const seen = watched((c: Client, key: K) =>
      Effect.map(AtomRegistry.AtomRegistry, (registry) => view.events(c, key, lookedForAfter(registry, key))).pipe(
        Stream.unwrap,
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
        // Opened once the key shows a state: no press is put on before, and its place says where to begin.
        if (O.isSome(snapshot)) get.mount(seen(key))
        const member = get(memberKey)
        const position = O.flatMap(snapshot, (shown) => O.fromNullOr(shown.position))
        const settled = (change: Pending<S>): boolean =>
          O.exists(change.eventSeq, (seq) => O.exists(snapshot, (shown) => shown.cursor >= seq)) ||
          O.exists(position, (at) => A.some(change.committed, (commit) => Commit.coveredBy(commit, at)))
        const mine = A.filter(get(changes(key)), (change) => sameMemberKey(change.member, member))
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
        ) => O.Option<Omit<Pending<S>, "member" | "committed" | "eventSeq" | "pressedAt">>
      ): (registry: AtomRegistry.AtomRegistry) => void
      (
        registry: AtomRegistry.AtomRegistry,
        key: K,
        made: (
          snapshot: Snapshot<S>,
          version: number
        ) => O.Option<Omit<Pending<S>, "member" | "committed" | "eventSeq" | "pressedAt">>
      ): void
    } = dual(
      3,
      (
        registry: AtomRegistry.AtomRegistry,
        key: K,
        made: (
          snapshot: Snapshot<S>,
          version: number
        ) => O.Option<Omit<Pending<S>, "member" | "committed" | "eventSeq" | "pressedAt">>
      ): void => {
        // Only a key the screen holds is read: reading one it does not would open its watch for nothing.
        if (!registry.getNodes().has(shown(key))) return
        registry.get(shown(key)).pipe(
          AsyncResult.value,
          O.flatMap((snapshot) =>
            made(
              snapshot,
              snapshot.cursor + A.reduce(registry.get(live(key)), 0, (sum, change) => sum + change.events)
            ).pipe(O.map((change) => ({ ...change, pressedAt: snapshot.cursor })))
          ),
          O.map((change) =>
            registry.update(
              changes(key),
              A.append({ ...change, member: registry.get(memberKey), committed: [], eventSeq: O.none() })
            )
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
          O.map(O.liftPredicate(exit.value, Committed.is), (receipt) =>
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
              return Prediction.$match(prediction, {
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
                Rejected: () => O.none(),
                Unpredictable: () => O.none()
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
  return { ...api, query, command, sendCommand, queried, watched, followed, predicted }
})
