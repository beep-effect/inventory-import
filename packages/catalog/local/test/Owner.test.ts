/**
 * Tabs ask the one worker that holds the lock, over real channels. Only that worker reads the network, and only when
 * the server offers the feed.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import * as TestClock from "effect/testing/TestClock"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { Coverage } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { Command, Compare, Enrollment, Reply, Request, Start } from "@inventory/catalog-local/Draft"

import { InventoryReplica } from "../src/internal/inventoryReplica.ts"
import { migrations } from "../src/internal/migrations.ts"
import { serve } from "../src/internal/owner.ts"
import type { FeedServer } from "./feedServer.ts"
import { feedServer, itemMessage, markerMessage, stored, until, upToDate } from "./feedServer.ts"
import { draftSource } from "./savedDraft.ts"

const open = () =>
  InventoryReplica.layer.pipe(
    Layer.provideMerge(Digest.layerWebCrypto),
    Layer.provideMerge(Database.layer({ dataDir: "memory://", migrations, beforeOpen: Effect.void })),
    Layer.provideMerge(FetchHttpClient.layer)
  )
type Services = Database | InventoryReplica | Digest.Digest | HttpClient.HttpClient | Scope.Scope
type Failure = DatabaseFailure | S.SchemaError

const oak = "SHH-9574"
const compare = Compare.make({ skus: [oak, "SHH-0001"] })
const denied = DatabaseFailure.make({ during: "Transaction" })

const isVerified = (reply: Reply): boolean => Reply.guards.Compared(reply) && Coverage.guards.Verified(reply.coverage)

interface Tab {
  /** Sends one command and waits for the reply that names this tab and this request. */
  readonly ask: (command: Request["command"]) => Effect.Effect<Reply, S.SchemaError>
}

const openTab = Effect.fnUntraced(function* (input: {
  readonly enrollment: Enrollment
  readonly owner: Reply.Encoded
}): Effect.fn.Return<Tab, never, Scope.Scope> {
  const { enrollment, owner } = input
  const tab = SecureRandom.uuidV4Unsafe()
  const heard = yield* Queue.unbounded<Reply>()
  const channel = yield* Effect.acquireRelease(
    Effect.sync(() => new BroadcastChannel(Enrollment.channel(enrollment))),
    (held) => Effect.sync(() => held.close())
  )
  channel.onmessage = (event: MessageEvent<unknown>) => {
    O.map(Reply.decodeUnknownOption(event.data), (reply) => {
      if (!Reply.guards.Owner(reply) && reply.tab === tab) Queue.offerUnsafe(heard, reply)
    })
  }
  return {
    ask: Effect.fnUntraced(function* (command): Effect.fn.Return<Reply, S.SchemaError> {
      const request = Request.make({ enrollment, tab, owner: owner.owner, id: SecureRandom.uuidV4Unsafe(), command })
      const wire = yield* Request.encodeEffect(request)
      channel.postMessage(wire)
      return yield* Queue.take(heard)
    })
  }
})

interface Running {
  readonly server: FeedServer
  readonly access: Ref.Ref<Effect.Effect<void, DatabaseFailure>>
  readonly first: Tab
  readonly second: Tab
}

/** One worker serving two tabs. */
const running = Effect.fnUntraced(function* (offered: {
  readonly feed?: boolean
}): Effect.fn.Return<Running, never, Services> {
  const enrollment = Enrollment.make({ scope: Str.repeat("a", 64), grant: SecureRandom.uuidV4Unsafe() })
  const server = yield* feedServer(2)
  const access = yield* Ref.make<Effect.Effect<void, DatabaseFailure>>(Effect.void)
  const ready = yield* Queue.unbounded<Reply.Encoded>()
  yield* serve({
    start: Start.cases.Serve.make({ enrollment, ...offered }),
    origin: "https://inventory.test",
    check: () => access.pipe(Ref.get, Effect.flatten),
    announce: (hello) => Queue.offerUnsafe(ready, hello)
  }).pipe(Effect.provideService(FetchHttpClient.Fetch, server.fetch), Effect.forkScoped)
  const owner = yield* Queue.take(ready)
  const first = yield* openTab({ enrollment, owner })
  const second = yield* openTab({ enrollment, owner })
  return { server, access, first, second }
})

it.layer(open())("The feed offered", (it) => {
  it.effect(
    "answers a second tab from the owner's copy, and nobody once access is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const { access, first, second, server } = yield* running({ feed: true })
      const request = yield* server.next
      const early = yield* first.ask(compare)
      expect(Reply.guards.Compared(early)).toBe(true)
      expect(early).toMatchObject({ coverage: { kind: "Never" }, items: [] })
      const fields = stored([oak, "12.5"])
      const marker = yield* markerMessage({ items: [fields], position: 2 })
      request.answer({ messages: [itemMessage({ fields }), marker, upToDate], offset: "1_0" })
      yield* server.next
      yield* until({ look: first.ask(compare), wanted: isVerified })
      const replies = yield* Effect.forEach([first, second], (tab) => tab.ask(compare), { concurrency: 1 })
      for (const reply of replies)
        expect(reply).toMatchObject({ coverage: { kind: "Verified" }, items: [{ sku: oak }] })
      // Both tabs were answered while one request, the owner's, stayed open.
      const others = yield* Queue.size(server.asked)
      expect(others).toBe(0)
      yield* Ref.set(access, Effect.fail(denied))
      const refused = yield* second.ask(compare)
      expect(Reply.guards.Failed(refused)).toBe(true)
    })
  )
})

it.layer(open())("The feed not offered", (it) => {
  it.effect(
    "makes no request at all and keeps the draft as before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const { first, second, server } = yield* running({})
      const source = yield* draftSource
      const staged = yield* first.ask(Command.cases.Stage.make({ source }))
      expect(Reply.guards.Saved(staged)).toBe(true)
      for (const _ of A.range(1, 5)) {
        yield* TestClock.adjust("1 minute")
        const seen = yield* second.ask(Command.cases.Read.make({}))
        expect(seen).toMatchObject({ draft: { value: { revision: 0 } } })
      }
      const found = yield* second.ask(compare)
      expect(found).toMatchObject({ coverage: { kind: "Never" }, items: [] })
      const request = yield* Queue.poll(server.asked)
      assertNone(request)
      expect(MutableRef.get(server.heads)).toBe(0)
    })
  )
})
