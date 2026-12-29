/**
 * The feed's reader with the real client and a real engine, against a server answered by hand. What the client was
 * told but the database did not keep must be asked for again, and nothing may be stored once access is gone.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Order from "effect/Order"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import * as TestClock from "effect/testing/TestClock"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { keepCurrent, scopeHeader, shapePath } from "../src/internal/inventoryFeed.ts"
import { InventoryReplica } from "../src/internal/inventoryReplica.ts"
import { migrations } from "../src/internal/migrations.ts"
import type { Asked, FeedServer } from "./feedServer.ts"
import { feedServer, headAt, itemMessage, markerMessage, stored, until, upToDate } from "./feedServer.ts"

const open = () =>
  InventoryReplica.layer.pipe(
    Layer.provideMerge(Digest.layerWebCrypto),
    Layer.provideMerge(Database.layer({ dataDir: "memory://", migrations, beforeOpen: Effect.void })),
    Layer.provideMerge(FetchHttpClient.layer)
  )
type Services = InventoryReplica | Digest.Digest | HttpClient.HttpClient | Scope.Scope
type Failure = DatabaseFailure | S.SchemaError
type Guard = Effect.Effect<void, DatabaseFailure>

class Broke extends S.TaggedError<Broke, { readonly brand: unique symbol }>()("Broke", {}) {}

const oak = "SHH-9574"
const scope = Str.repeat("a", 64)
const denied = DatabaseFailure.make({ during: "Transaction" })

/** One item at this cost, the marker that covers it and the end of the answer. */
const whole = Effect.fnUntraced(function* (input: {
  readonly cost: string
  readonly position: number
}): Effect.fn.Return<ReadonlyArray<unknown>, S.SchemaError, Digest.Digest> {
  const fields = stored([oak, input.cost])
  const marker = yield* markerMessage({ items: [fields], position: input.position })
  return [itemMessage({ fields }), marker, upToDate]
})

const shown = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>, Failure, InventoryReplica> {
  const replica = yield* InventoryReplica
  const { coverage, items } = yield* replica.compare({ skus: [oak], guard: Effect.void })
  const written = yield* Effect.forEach(items, (item) => ItemFields.encodeEffect(item), { concurrency: 1 })
  return [coverage.kind, ...A.map(written, (item) => item.unitCost)]
})

/** Looks until the copy shows this. The client may ask for more before the last answer is stored. */
const shows = (wanted: ReadonlyArray<string>): Effect.Effect<ReadonlyArray<string>, Failure, InventoryReplica> =>
  until({ look: shown(), wanted: (now) => A.join(now, " ") === A.join(wanted, " ") })

const asks = ({ url }: Asked) => ({
  offset: url.searchParams.get("offset"),
  handle: url.searchParams.get("handle"),
  live: url.searchParams.get("live")
})
const fromStart = { offset: "-1", handle: null, live: null }

interface Reading {
  readonly server: FeedServer
  /** The request the client left open after its first copy was verified. */
  readonly waiting: Asked
}

/** Reads a first copy at position 2 until it is verified and the client waits for changes. */
const reading = Effect.fnUntraced(function* (guard: Guard): Effect.fn.Return<Reading, Failure, Services> {
  const server = yield* feedServer(2)
  yield* keepCurrent({ origin: "https://inventory.test", scope, guard }).pipe(
    Effect.provideService(FetchHttpClient.Fetch, server.fetch),
    Effect.forkScoped
  )
  const first = yield* server.next
  expect(asks(first)).toEqual(fromStart)
  const messages = yield* whole({ cost: "12.5", position: 2 })
  first.answer({ messages, offset: "1_0" })
  const waiting = yield* server.next
  expect(asks(waiting)).toEqual({ offset: "1_0", handle: "first", live: "true" })
  yield* shows(["Verified", "12.5"])
  return { server, waiting }
})

for (const [what, fault] of [
  ["a failed apply", Effect.fail(denied)],
  ["an exception in the subscriber", Effect.die(Broke.make({}))]
] as const)
  it.layer(open())(`After ${what}`, (it) => {
    it.effect(
      "asks again from the place last stored",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
        const plan = yield* Ref.make<Guard>(Effect.void)
        const guard = Ref.getAndSet(plan, Effect.void).pipe(Effect.flatten)
        const { server, waiting } = yield* reading(guard)
        const messages = yield* whole({ cost: "13.5", position: 3 })
        MutableRef.set(server.head, headAt(3))
        yield* Ref.set(plan, fault)
        waiting.answer({ messages, offset: "2_0", cursor: "2" })
        const again = yield* server.reopened
        expect(asks(again)).toEqual({ offset: "1_0", handle: "first", live: null })
        const held = yield* shown()
        expect(held).toEqual(["Verified", "12.5"])
        // The same cursor again: the client must not take a new reading for a cached answer.
        again.answer({ messages, offset: "2_0", cursor: "2" })
        const after = yield* server.next
        expect(asks(after)).toEqual({ offset: "2_0", handle: "first", live: "true" })
        yield* shows(["Verified", "13.5"])
      })
    )
  })

it.layer(open())("Access", (it) => {
  it.effect(
    "lost while a request is open, stores nothing and asks for nothing until it returns",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const access = yield* Ref.make<Guard>(Effect.void)
      const { server, waiting } = yield* reading(access.pipe(Ref.get, Effect.flatten))
      const heads = server.heads.current
      const messages = yield* whole({ cost: "13.5", position: 3 })
      yield* Ref.set(access, Effect.fail(denied))
      waiting.answer({ messages, offset: "2_0", cursor: "2" })
      // Each look takes its turn at the database after whatever the reader does there.
      for (const _ of A.range(1, 10)) {
        yield* TestClock.adjust("1 minute")
        const held = yield* shown()
        expect(held).toEqual(["Verified", "12.5"])
      }
      const pending = yield* Queue.clear(server.asked)
      const open = A.filter(pending, ({ request }) => !request.signal.aborted)
      expect(open).toEqual([])
      expect(server.heads.current).toBe(heads)
      yield* Ref.set(access, Effect.void)
      const again = yield* server.reopened
      expect(asks(again)).toEqual({ offset: "1_0", handle: "first", live: null })
    })
  )
})

it.layer(open())("The requests", (it) => {
  it.effect(
    "name the scope, stay on the page's origin and leave the shape to the server",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const { waiting } = yield* reading(Effect.void)
      expect(waiting.url.origin).toBe("https://inventory.test")
      expect(waiting.url.pathname).toBe(shapePath)
      const names = A.fromIterable(waiting.url.searchParams.keys())
      expect(A.sort(names, Order.String)).toEqual(["cursor", "handle", "live", "offset"])
      expect(waiting.request.headers.get(scopeHeader)).toBe(scope)
      expect(waiting.request).toMatchObject({
        mode: "same-origin",
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error"
      })
    })
  )
})

it.layer(open())("Reading from the start again", (it) => {
  it.effect(
    "keeps the verified items through a refetch, an unreadable message and a lost change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const { server, waiting } = yield* reading(Effect.void)
      waiting.refetch("second")
      const refetched = yield* server.reopened
      expect(asks(refetched)).toMatchObject({ offset: "-1", live: null })
      const held = ["Behind", "12.5"]
      yield* shows(held)
      refetched.answer({
        messages: [{ headers: { operation: "insert" }, value: { kind: "Other", item: "x" } }, upToDate],
        offset: "3_0",
        handle: "second"
      })
      const unread = yield* server.reopened
      expect(asks(unread)).toEqual(fromStart)
      const afterUnread = yield* shown()
      expect(afterUnread).toEqual(held)
      const messages = yield* whole({ cost: "13.5", position: 2 })
      unread.answer({
        messages: [...messages, itemMessage({ fields: stored([oak, "12.75"]) }), upToDate],
        offset: "4_0",
        handle: "second"
      })
      const wrong = yield* server.reopened
      expect(asks(wrong)).toEqual(fromStart)
      const afterWrong = yield* shown()
      expect(afterWrong).toEqual(held)
      wrong.answer({ messages, offset: "5_0", handle: "second" })
      yield* shows(["Verified", "13.5"])
    })
  )
})
