/**
 * Two tabs and the one worker that serves them, over real channels and with a server the test answers by hand.
 *
 * @packageDocumentation
 */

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

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { Coverage } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import type { OwnerAccess } from "@inventory/catalog-local/Draft"
import { Compare, Enrollment, Reply, Request, Start } from "@inventory/catalog-local/Draft"

import { InventoryReplica } from "../src/internal/inventoryReplica.ts"
import { migrations } from "../src/internal/migrations.ts"
import { serve } from "../src/internal/owner.ts"
import type { FeedServer } from "./feedServer.ts"
import { feedServer } from "./feedServer.ts"

/** One worker's database, new for every use. */
export const memory = Database.layer({ dataDir: "memory://", migrations, beforeOpen: Effect.void })

/** A database with what the worker needs beside it. */
export const open = <Beside = never>(database: Layer.Layer<Database | Beside, DatabaseFailure>) =>
  InventoryReplica.layer.pipe(
    Layer.provideMerge(Digest.layerWebCrypto),
    Layer.provideMerge(database),
    Layer.provideMerge(FetchHttpClient.layer)
  )
export type Services = Database | InventoryReplica | Digest.Digest | HttpClient.HttpClient | Scope.Scope
export type Failure = DatabaseFailure | S.SchemaError

export const oak = "SHH-9574"
export const compare = Compare.make({ skus: [oak, "SHH-0001"] })
export const denied = DatabaseFailure.make({ during: "Transaction" })

export const isVerified = (reply: Reply): boolean =>
  Reply.guards.Compared(reply) && Coverage.guards.Verified(reply.coverage)

export interface Tab {
  /** Sends one command and waits for the reply that names this tab and this request. */
  readonly ask: (command: Request["command"]) => Effect.Effect<Reply, S.SchemaError>
}

export const openTab = Effect.fnUntraced(function* (input: {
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

export interface Running {
  readonly server: FeedServer
  readonly access: Ref.Ref<Effect.Effect<void, DatabaseFailure>>
  readonly first: Tab
  readonly second: Tab
  /** What the worker told every tab about a delivery, in order. */
  readonly delivered: Queue.Queue<SharedDraft>
  /** What the worker says of itself to a tab that asks who answers. */
  readonly discover: Effect.Effect<OwnerAccess>
  /** The access that a tab which asked nothing knew of when each reply to another tab came, in order. */
  readonly knew: Queue.Queue<O.Option<OwnerAccess>>
}

/** One worker serving two tabs. */
export const running = Effect.fnUntraced(function* (offered: {
  readonly feed?: boolean
  readonly sharesAs?: O.Option<string>
}): Effect.fn.Return<Running, never, Services> {
  const enrollment = Enrollment.make({ scope: Str.repeat("a", 64), grant: SecureRandom.uuidV4Unsafe() })
  const server = yield* feedServer(2)
  const access = yield* Ref.make<Effect.Effect<void, DatabaseFailure>>(Effect.void)
  const ready = yield* Queue.unbounded<Reply.Encoded>()
  const delivered = yield* Queue.unbounded<SharedDraft>()
  const greeted = yield* Queue.unbounded<OwnerAccess>()
  const known = MutableRef.make(O.none<OwnerAccess>())
  const knew = yield* Queue.unbounded<O.Option<OwnerAccess>>()
  const everyTab = yield* Effect.acquireRelease(
    Effect.sync(() => new BroadcastChannel(Enrollment.channel(enrollment))),
    (held) => Effect.sync(() => held.close())
  )
  everyTab.onmessage = (event: MessageEvent<unknown>) => {
    O.map(Reply.decodeUnknownOption(event.data), (reply) => {
      if (Reply.guards.Delivered(reply)) return Queue.offerUnsafe(delivered, reply.sharing)
      if (!Reply.guards.Owner(reply)) return Queue.offerUnsafe(knew, MutableRef.get(known))
      MutableRef.set(known, O.some(reply.access))
      return Queue.offerUnsafe(greeted, reply.access)
    })
  }
  yield* serve({
    start: Start.cases.Serve.make({ enrollment, ...offered }),
    origin: "https://inventory.test",
    check: () => access.pipe(Ref.get, Effect.flatten),
    announce: (hello) => Queue.offerUnsafe(ready, hello)
  }).pipe(Effect.provideService(FetchHttpClient.Fetch, server.fetch), Effect.forkScoped)
  const owner = yield* Queue.take(ready)
  const first = yield* openTab({ enrollment, owner })
  const second = yield* openTab({ enrollment, owner })
  const discover = Queue.clear(greeted).pipe(
    Effect.andThen(Effect.sync(() => everyTab.postMessage("Discover"))),
    Effect.andThen(Queue.take(greeted))
  )
  return { server, access, first, second, delivered, discover, knew }
})
