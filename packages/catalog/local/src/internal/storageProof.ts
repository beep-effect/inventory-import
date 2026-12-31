/**
 * What the private worker reads and writes to prove that the browser keeps the saved work.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { Start } from "../Draft.schema.ts"
import { privateProbe } from "./privateProbe.ts"

const denied = () => DatabaseFailure.make({ during: "Transaction" })

/**
 * Proves the storage as `start` asks, between two questions to the page.
 *
 * **Details**
 *
 * A write proof replaces the nonce and takes the reserve back. A read proof finds that nonce in a newly opened database.
 * A proof of the last save writes nothing, so a full disk does not refuse it. It accepts the nonce of any earlier proof.
 *
 * **Gotchas**
 *
 * A database that the browser cleared is made anew when it opens, and its table of nonces is empty. No proof accepts that.
 *
 * @category programs
 */
export const proveSaved = Effect.fn("PrivateDraft.proveSaved")(function* ({
  check,
  start
}: {
  readonly start: Exclude<Start, { readonly _tag: "Serve" }>
  readonly check: Effect.Effect<void, DatabaseFailure>
}): Effect.fn.Return<void, DatabaseFailure, Database> {
  const db = yield* Database
  const nonce = start.enrollment.grant
  const isWrite = Start.guards.WriteProbe(start)
  yield* db.transaction(
    Effect.fnUntraced(function* (tx): Effect.fn.Return<void, DatabaseFailure> {
      yield* check
      if (isWrite) {
        yield* tx.delete(privateProbe).pipe(Effect.mapError(denied))
        yield* tx.insert(privateProbe).values({ nonce }).pipe(Effect.mapError(denied))
      }
      const saved = yield* tx.select().from(privateProbe).pipe(Effect.mapError(denied))
      const isKnown = A.every(saved, (row) => Start.guards.LastSaveProbe(start) || row.nonce === nonce)
      if (saved.length !== 1 || !isKnown) return yield* denied()
      yield* check
    })
  )
  // The storage is proved without it. A browser with less room than that can still work, and each start asks again.
  if (isWrite)
    yield* db.keepReserve.pipe(
      Effect.ignoreCause({ log: "Warn", message: "There was no room for the reserve, so a full disk refuses a save" })
    )
})
