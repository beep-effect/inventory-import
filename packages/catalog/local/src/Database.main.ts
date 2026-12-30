/**
 * The private database worker. It opens the enrollment's database behind the page's permission and then proves the
 * storage or serves the enrollment.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import type { UnopenedBecause } from "./Draft.schema.ts"
import { Enrollment, Start, Unopened } from "./Draft.schema.ts"
import { InventoryReplica } from "./internal/inventoryReplica.ts"
import { migrations } from "./internal/migrations.ts"
import { serve } from "./internal/owner.ts"
import { privateProbe } from "./internal/privateProbe.ts"
import { unopenedBecause } from "./internal/refusal.ts"

// The worker shares a DOM project with the page. Its dedicated port is the only authority for a request.
declare function postMessage(message: string, transfer: ReadonlyArray<MessagePort>): void

/** With 4 MB a save on a full disk was still refused in a real browser. With 8 MB it was stored. */
const reserveBytes = 8_000_000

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
  // The storage is proved without it. A browser with less room than that can still work, and each start asks again.
  if (Start.guards.WriteProbe(start))
    yield* db.keepReserve.pipe(
      Effect.ignoreCause({ log: "Warn", message: "There was no room for the reserve, so a full disk refuses a save" })
    )
})

const refuse = (because: UnopenedBecause) => {
  self.postMessage(Unopened.make({ because }))
  self.postMessage("Unavailable")
}

const open = (start: Start) => {
  const { enrollment } = start
  const database = Database.layer({
    dataDir: `idb://private-csv-${enrollment.scope}`,
    migrations,
    beforeOpen: check(false),
    reserve: { name: Enrollment.reserve(enrollment.scope), bytes: reserveBytes }
  })
  const layer = InventoryReplica.layer.pipe(
    Layer.provide(Digest.layerWebCrypto),
    Layer.provideMerge(database),
    Layer.merge(FetchHttpClient.layer)
  )
  const operation = Start.guards.Serve(start)
    ? serve({ start, origin: self.location.origin, check, announce: (ready) => self.postMessage(ready) })
    : probe(start)
  Effect.runFork(
    operation.pipe(
      Layer.effectDiscard,
      Layer.provide(layer),
      Layer.build,
      Effect.scoped,
      Effect.matchCause({
        onFailure: (cause) => cause.pipe(unopenedBecause, refuse),
        onSuccess: () => self.postMessage("Verified")
      })
    )
  )
}

self.onmessage = (event: MessageEvent<unknown>) => {
  self.onmessage = null
  // Without an answer the page would wait for an owner until its time runs out.
  O.match(Start.decodeUnknownOption(event.data), { onNone: () => refuse("NotOpened"), onSome: open })
}
