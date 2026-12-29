/**
 * A Shape server and the inventory behind it, held in memory. A test sees each request as it comes in and answers it
 * by hand, so it decides what is in flight when something fails.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as TestClock from "effect/testing/TestClock"

import { UnknownValue } from "@beep/schema/Wire"

import { comparisonDigest } from "@inventory/catalog-contract/Comparison/ComparisonDigest.rules"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { headPath } from "../src/internal/inventoryFeed.ts"
import type { ShapeMessage } from "../src/internal/shapeMessage.ts"

export const generation = "0199f0a0-0000-4000-8000-000000000001"
export const nextGeneration = "0199f0a0-0000-4000-8000-000000000002"
export const source = "0123456789abcdef0123456789abcdef"
export const organizationId = "org_prairie"

/** The encoded head of the inventory's own log. */
export const headAt = (position: number): ScopeHead.Encoded => ({ organizationId, source, position })

// A value that cannot be written becomes an empty text, which no reader of the feed accepts.
const text = (value: unknown) => UnknownValue.FromJson.encodeOption(value).pipe(O.toArray, A.join(""))

/** One encoded item, named by its SKU and cost: what the tests change. */
export const stored = ([sku, unitCost]: readonly [sku: string, unitCost: string]): ItemFields.Encoded => ({
  sku,
  name: "Oak Foam Insert",
  description: null,
  category: "Packaging",
  uom: "EA",
  unitCost,
  quantityOnHand: 3845,
  reorderPoint: null,
  stocking: { kind: "Active" },
  lotTracked: false,
  tags: [],
  firstReceivedOn: null,
  dimensions: null,
  vendors: []
})

/** The message that writes one item. */
export const itemMessage = (input: {
  readonly fields: ItemFields.Encoded
  readonly build?: string
  readonly owner?: string
}): ShapeMessage.Encoded => {
  const { build, fields, owner } = { build: generation, owner: organizationId, ...input }
  return {
    headers: { operation: "insert" },
    value: {
      kind: "Item",
      item: `${owner}/${fields.sku}`,
      generation: build,
      body: text({ organizationId: owner, position: 1, format: 1, fields })
    }
  }
}

export const removal = (sku: string): ShapeMessage.Encoded => ({
  headers: { operation: "delete" },
  value: { kind: "Item", item: `${organizationId}/${sku}` }
})

/** The message that says what a complete copy holds: these items, at this position. */
export const markerMessage = Effect.fnUntraced(function* (input: {
  readonly items: ReadonlyArray<ItemFields.Encoded>
  readonly position: number
}): Effect.fn.Return<ShapeMessage.Encoded, S.SchemaError, Digest.Digest> {
  const items = yield* Effect.forEach(input.items, (item) => ItemFields.decodeEffect(item), { concurrency: 1 })
  const head = yield* S.decodeEffect(ScopeHead)(headAt(input.position))
  const digest = yield* comparisonDigest({ organizationId: head.organizationId, items })
  const body = { generation, cut: { ...headAt(input.position), count: items.length, digest } }
  return {
    headers: { operation: "update" },
    value: { kind: "Coverage", item: organizationId, generation, body: text(body) }
  }
})

export const upToDate: ShapeMessage.Encoded = { headers: { control: "up-to-date" } }
export const mustRefetch: ShapeMessage.Encoded = { headers: { control: "must-refetch" } }

/** Looks again until it finds what is wanted, and lets everything else run in between. */
export const until = <A, E, R>(input: {
  readonly look: Effect.Effect<A, E, R>
  readonly wanted: (seen: A) => boolean
}): Effect.Effect<A, E, R> => input.look.pipe(Effect.tap(Effect.yieldNow), Effect.repeat({ until: input.wanted }))

/** One request of the client, still open. */
export interface Asked {
  readonly url: URL
  readonly request: Request
  /** Sends the messages, and the place they lead to. */
  readonly answer: (input: {
    readonly messages: ReadonlyArray<unknown>
    readonly offset: string
    readonly handle?: string
    /** An open request needs one; a server may send it on any answer. */
    readonly cursor?: string
  }) => void
  readonly refuse: (status: number) => void
  /** Says that the feed asked for is gone and names the one that replaced it. */
  readonly refetch: (handle: string) => void
}

const schema = text(R.fromEntries(A.map(["kind", "item", "generation", "body"], (n) => [n, { type: "text" }])))

/** The server, as a test holds it. */
export interface FeedServer {
  readonly fetch: typeof globalThis.fetch
  /** The requests nobody has taken yet. */
  readonly asked: Queue.Queue<Asked>
  /** What the inventory's own log answers, and how often it was asked. */
  readonly head: MutableRef.MutableRef<ScopeHead.Encoded>
  readonly heads: MutableRef.MutableRef<number>
  /** The next request, however long the reader pauses before it. */
  readonly next: Effect.Effect<Asked>
  /** The next request that starts a reading, past any the client opened to wait for changes. */
  readonly reopened: Effect.Effect<Asked>
}

/**
 * Opens a server. `head` is what the inventory's own log answers and may be changed while the test runs.
 */
export const feedServer = Effect.fnUntraced(function* (position: number): Effect.fn.Return<FeedServer> {
  const asked = yield* Queue.unbounded<Asked>()
  const head = MutableRef.make(headAt(position))
  const heads = MutableRef.make(0)
  const answer = Effect.gen(function* () {
    const { source: request } = yield* HttpServerRequest.HttpServerRequest
    if (!(request instanceof Request)) return HttpServerResponse.empty({ status: 500 })
    const url = new URL(request.url)
    if (url.pathname === headPath) {
      MutableRef.increment(heads)
      return HttpServerResponse.fromWeb(Response.json(head.current))
    }
    const reply = yield* Deferred.make<Response>()
    const respond = (response: Response) => {
      Deferred.doneUnsafe(reply, Effect.succeed(response))
    }
    yield* Queue.offer(asked, {
      url,
      request,
      refuse: (status) => respond(new Response("no", { status })),
      refetch: (handle) =>
        respond(Response.json([mustRefetch], { status: 409, headers: { "electric-handle": handle } })),
      answer: (input) => {
        const { cursor, handle, messages, offset } = { handle: "first", cursor: [], ...input }
        respond(
          Response.json(messages, {
            headers: {
              "electric-handle": handle,
              "electric-offset": offset,
              "electric-schema": schema,
              ...R.fromEntries(A.map(A.ensure(cursor), (value) => ["electric-cursor", value])),
              ...(A.contains(messages, upToDate) ? { "electric-up-to-date": "" } : {})
            }
          })
        )
      }
    })
    const response = yield* Deferred.await(reply)
    return HttpServerResponse.fromWeb(response)
  }).pipe(Effect.interruptible)
  const handler = HttpEffect.toWebHandler(answer)
  const fetch: typeof globalThis.fetch = (input, init) => handler(new Request(input, init))
  // Many turns to a second, so the clock hardly moves while the reader is at work.
  const turns = Effect.yieldNow.pipe(Effect.repeat({ times: 50 }))
  const wait = TestClock.adjust("1 second").pipe(Effect.andThen(turns), Effect.forever)
  const next = Effect.raceFirst(Queue.take(asked), wait)
  const reopened = next.pipe(Effect.repeat({ until: ({ url }) => !url.searchParams.has("live") }))
  return { fetch, asked, head, heads, next, reopened }
})
