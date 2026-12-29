/**
 * Reads the inventory feed of one organization for as long as the worker lives. The network is read outside every
 * transaction, and answers are stored one at a time in the order they came.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { Offset } from "@electric-sql/client"
import { FetchError, ShapeStream } from "@electric-sql/client"

import type { DatabaseFailure } from "@beep/pglite/Database"

import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"

import { $I } from "./identity.ts"
import { InventoryReplica } from "./inventoryReplica.ts"
import { ShapeMessage } from "./shapeMessage.ts"

/**
 * Where the feed is read, on the page's own origin.
 *
 * @category constants
 */
export const shapePath = "/api/inventory-comparison/shape"

/**
 * Where the head of the inventory's own log is read.
 *
 * @category constants
 */
export const headPath = "/api/inventory-comparison/head"

/**
 * Names the prepared membership on both requests. The server still decides from the session what may be read.
 *
 * @category constants
 */
export const scopeHeader = "x-offline-scope"

const sameOrigin = {
  mode: "same-origin",
  credentials: "same-origin",
  cache: "no-store",
  redirect: "error"
} satisfies RequestInit

// The client also names a log mode, which only the server may choose.
const sent = ["live", "handle", "offset", "cursor", "expired_handle", "cache-buster"]

const onlySent = (input: RequestInfo | URL): URL => {
  const url = new URL(input instanceof Request ? input.url : input)
  for (const name of A.fromIterable(url.searchParams.keys())) if (!A.contains(sent, name)) url.searchParams.delete(name)
  return url
}

class FeedStopped extends S.TaggedError<FeedStopped, { readonly brand: unique symbol }>($I.id("FeedStopped"))(
  "FeedStopped",
  {
    rebuild: S.Boolean.annotateKey({ description: "Whether what is stored can no longer be continued" })
  },
  { description: "Reading the inventory feed stopped" }
) {
  static readonly is = S.is(this)
}

const isOffset = (text: string): text is Offset => /^\d+_(\d+|inf)$/.test(text)

const stopped = () => FeedStopped.make({ rebuild: false })
const unusable = () => FeedStopped.make({ rebuild: true })

// The client gives up at once on any refusal but 429 and 5xx. A 400 to a reading that went on from a stored place says
// that the server does not know the place, and asking for it again would get the same answer. Every other refusal is
// about access or the route, so the copy is kept.
const refusal = (input: { readonly error: Error; readonly wentOn: boolean }): FeedStopped =>
  input.wentOn && input.error instanceof FetchError && input.error.status === 400 ? unusable() : stopped()

// The client limits only the requests that wait for a change, to 45 seconds. An answer may be large and the line slow.
const longestSilence = Duration.minutes(5)

interface Delivery {
  readonly handle: O.Option<string>
  readonly offset: string
  readonly messages: unknown
}

/**
 * What the feed needs to know of its worker.
 *
 * @category models
 */
export interface FeedInput {
  readonly origin: string
  readonly scope: string
  /** Whether this browser may still read the organization. */
  readonly guard: Effect.Effect<void, DatabaseFailure>
}

const readHead = Effect.fn("InventoryFeed.head")(
  function* ({ origin, scope }: FeedInput): Effect.fn.Return<ScopeHead, FeedStopped, HttpClient.HttpClient> {
    const response = yield* HttpClient.get(new URL(headPath, origin), { headers: { [scopeHeader]: scope } }).pipe(
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(ScopeHead)),
      Effect.provideService(FetchHttpClient.RequestInit, sameOrigin),
      Effect.mapError(stopped)
    )
    return response
  },
  Effect.timeout("30 seconds"),
  Effect.mapError(stopped)
)

// The callback only queues an answer, so the client may already ask for the next one while the last is stored. The
// queue keeps their order. Once this scope closes the queue is shut and the client's open request is aborted.
const deliveries = Effect.fnUntraced(function* (
  input: FeedInput
): Effect.fn.Return<Queue.Dequeue<Delivery, FeedStopped>, DatabaseFailure, InventoryReplica | Scope.Scope> {
  const replica = yield* InventoryReplica
  const request = yield* FetchHttpClient.Fetch
  const place = yield* replica.resume(input.guard)
  const inbox = yield* Effect.acquireRelease(Queue.unbounded<Delivery, FeedStopped>(), Queue.shutdown)
  const stop = yield* Effect.acquireRelease(
    Effect.sync(() => new AbortController()),
    (controller) => Effect.sync(() => controller.abort())
  )
  // Without a place that can be read the feed is read from its start.
  const from = place.pipe(
    O.filterMap(({ handle, offset }) => (isOffset(offset) ? Result.succeed({ handle, offset }) : Result.failVoid))
  )
  // The client remembers by address where the last reading ended, and for a minute holds back the word that a new one
  // is up to date. A name of its own gives each reading a fresh start. `onlySent` drops it from the request.
  const url = new URL(shapePath, input.origin)
  url.searchParams.set("reading", SecureRandom.uuidV4Unsafe())
  const stream = new ShapeStream({
    ...O.match(from, {
      onNone: () => ({ offset: "-1" as const }),
      onSome: ({ handle, offset }) => ({ handle, offset })
    }),
    url: url.href,
    headers: { [scopeHeader]: input.scope },
    signal: stop.signal,
    fetchClient: (address, init) => request(onlySent(address), { ...init, ...sameOrigin }),
    onError: (error) => {
      Queue.failCauseUnsafe(inbox, Cause.fail(refusal({ error, wentOn: O.isSome(from) })))
    }
  })
  stream.subscribe((messages) => {
    const { lastOffset: offset } = stream
    const handle = O.fromUndefinedOr(stream.shapeHandle)
    Queue.offerUnsafe(inbox, { messages, offset, handle })
  })
  return inbox
})

const isUpToDate: (messages: ReadonlyArray<ShapeMessage>) => boolean = A.some(
  (message) => ShapeMessage.guards.Control(message) && message.headers.control === "up-to-date"
)

const receive = Effect.fnUntraced(function* (input: {
  readonly feed: FeedInput
  readonly delivery: Delivery
}): Effect.fn.Return<boolean, FeedStopped | DatabaseFailure, InventoryReplica | HttpClient.HttpClient> {
  const { feed, delivery } = input
  const { guard } = feed
  const replica = yield* InventoryReplica
  const messages = yield* ShapeMessage.decodeAnswer(delivery.messages).pipe(Effect.mapError(unusable))
  const handle = yield* delivery.handle.pipe(Effect.fromOption, Effect.mapError(unusable))
  const stored = yield* replica.apply({ batch: { messages, handle, offset: delivery.offset }, guard })
  if (!stored) return yield* unusable()
  if (!isUpToDate(messages)) return false
  const at = yield* DateTime.now
  const head = yield* readHead(feed)
  const settled = yield* replica.settle({ head, at, guard })
  if (settled === "Broken") return yield* unusable()
  return true
})

const read = Effect.fnUntraced(function* (input: {
  readonly feed: FeedInput
  readonly failures: Ref.Ref<number>
}): Effect.fn.Return<never, FeedStopped | DatabaseFailure, InventoryReplica | HttpClient.HttpClient | Scope.Scope> {
  const { feed, failures } = input
  const inbox = yield* deliveries(feed)
  let caughtUp = false
  for (;;) {
    const delivery = yield* Queue.take(inbox).pipe(
      Effect.timeoutOrElse({ duration: longestSilence, orElse: () => Effect.fail(stopped()) })
    )
    const upToDate = yield* receive({ feed, delivery })
    // Catching up proves little: the request that waits for a change may still be refused each time.
    if (upToDate && caughtUp) yield* Ref.set(failures, 0)
    caughtUp = caughtUp || upToDate
  }
})

const rebuilds = flow(
  Cause.findErrorOption<FeedStopped | DatabaseFailure>,
  O.exists((error) => FeedStopped.is(error) && error.rebuild)
)

const pause = (failures: number) => Duration.seconds(Num.min(60, 2 ** Num.min(failures, 6)))

/**
 * Keeps the copy current and never fails. Any stop, a defect included, ends that reading for good and starts another
 * from the place last stored, after a pause that doubles up to a minute.
 *
 * **Details**
 *
 * An answer nobody can read, one that continues another feed, a stored place the server refuses, and a copy that claims
 * to be complete and is not are different: going on from there would keep the fault, so the copy is read again from
 * the start.
 *
 * @category programs
 */
export const keepCurrent = Effect.fn("InventoryFeed.keepCurrent")(function* (
  feed: FeedInput
): Effect.fn.Return<never, never, InventoryReplica | HttpClient.HttpClient> {
  const replica = yield* InventoryReplica
  const failures = yield* Ref.make(0)
  for (;;) {
    const cause = yield* read({ feed, failures }).pipe(Effect.scoped, Effect.sandbox, Effect.flip)
    const rebuild = rebuilds(cause)
    const before = yield* Ref.getAndUpdate(failures, Num.increment)
    yield* Effect.logInfo("The inventory feed stopped and will be read again after a pause")
    if (rebuild)
      yield* replica
        .discard(feed.guard)
        .pipe(
          Effect.ignoreCause({ log: "Debug", message: "The copy could not be dropped and is read on from its place" })
        )
    yield* Effect.sleep(pause(before))
  }
})
