/**
 * Only the current lock holder serves the membership channel. A waiting worker announces a fresh generation
 * after a takeover. Neither a late request nor a reply addressed to another worker can move the draft.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { Command, Enrollment, Reply, Request, Start } from "./Draft.schema.ts"
import { execute } from "./internal/draftStore.ts"
import { migrations } from "./internal/migrations.ts"
import { privateProbe } from "./internal/privateProbe.ts"

// The worker shares a DOM project with the page. Its dedicated port is the only authority for a request.
declare function postMessage(message: string, transfer: ReadonlyArray<MessagePort>): void

const denied = () => DatabaseFailure.make({ during: "Transaction" })
const check = (write: boolean) =>
  Effect.callback<void, DatabaseFailure>((resume) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = (event: MessageEvent<unknown>) => {
      port1.close()
      resume(event.data === true ? Effect.void : Effect.fail(denied()))
    }
    postMessage(write ? "CheckWrite" : "CheckRead", [port2])
    return Effect.sync(() => port1.close())
  }).pipe(Effect.timeout("10 seconds"), Effect.mapError(denied))

const probe = Effect.fn("PrivateDraft.probe")(function* (
  start: Start
): Effect.fn.Return<void, DatabaseFailure, Database> {
  const db = yield* Database
  const nonce = start.enrollment.grant
  yield* db.transaction(
    Effect.fnUntraced(function* (tx): Effect.fn.Return<void, DatabaseFailure> {
      yield* check(false)
      if (Start.guards.WriteProbe(start)) {
        yield* tx.delete(privateProbe).pipe(Effect.mapError(denied))
        yield* tx.insert(privateProbe).values({ nonce }).pipe(Effect.mapError(denied))
      }
      const saved = yield* tx.select().from(privateProbe).pipe(Effect.mapError(denied))
      if (saved.length !== 1 || !O.exists(A.head(saved), (row) => row.nonce === nonce)) return yield* denied()
      yield* check(false)
    })
  )
})

const serve = Effect.fn("PrivateDraft.owner")(function* (
  enrollment: Enrollment
): Effect.fn.Return<never, S.SchemaError | DatabaseFailure, Database | Scope.Scope> {
  yield* check(false)
  const db = yield* Database
  const owner = SecureRandom.uuidV4Unsafe()
  const channel = yield* Effect.acquireRelease(
    Effect.sync(() => new BroadcastChannel(Enrollment.channel(enrollment))),
    (open) => Effect.sync(() => open.close())
  )
  const inbox = yield* Queue.unbounded<Request>()
  const hello = Reply.cases.Owner.make({ enrollment, owner, applied: db.applied })
  const ready = yield* Reply.encodeEffect(hello)
  channel.onmessage = (event: MessageEvent<unknown>) => {
    if (event.data === "Discover") channel.postMessage(ready)
    else
      O.map(Request.decodeUnknownOption(event.data), (value) => {
        if (
          value.owner === owner &&
          value.enrollment.scope === enrollment.scope &&
          value.enrollment.grant === enrollment.grant
        )
          Queue.offerUnsafe(inbox, value)
      })
  }
  channel.postMessage(ready)
  self.postMessage(ready)
  for (;;) {
    const request = yield* Queue.take(inbox)
    const { id, tab } = request
    const route = { enrollment, owner, id, tab }
    const guard = Effect.suspend(() =>
      request.owner === owner && request.enrollment.grant === enrollment.grant
        ? check(!Command.guards.Read(request.command))
        : Effect.fail(denied())
    )
    const result = yield* execute({ request, guard }).pipe(
      Effect.matchCause({
        onSuccess: (draft) => Reply.cases.Saved.make({ ...route, draft }),
        onFailure: () => Reply.cases.Failed.make(route)
      })
    )
    const wire = yield* Reply.encodeEffect(result)
    channel.postMessage(wire)
  }
})

self.onmessage = (event: MessageEvent<unknown>) => {
  self.onmessage = null
  O.map(Start.decodeUnknownOption(event.data), (start) => {
    const { enrollment } = start
    const layer = Database.layer({
      dataDir: `idb://private-csv-${enrollment.scope}`,
      migrations,
      beforeOpen: check(false)
    })
    const operation = Start.guards.Serve(start) ? serve(enrollment) : probe(start)
    Effect.runFork(
      operation.pipe(
        Layer.effectDiscard,
        Layer.provide(layer),
        Layer.build,
        Effect.scoped,
        Effect.matchCause({
          onFailure: () => self.postMessage("Unavailable"),
          onSuccess: () => self.postMessage("Verified")
        })
      )
    )
  })
}
