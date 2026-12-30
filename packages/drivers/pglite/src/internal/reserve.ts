/**
 * Bytes kept only to be given up. A full disk refuses to open the database again, and deleting this database makes the
 * room for it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import { isFull } from "./savedFiles.ts"

const store = "reserve"
const key = "bytes"

/**
 * Where the reserve lies and how much it holds.
 *
 * @category models
 */
export interface Reserve {
  /** Its own IndexedDB database, so that deleting it touches nothing that was saved. */
  readonly name: string
  readonly bytes: number
}

interface Refusal {
  readonly isFull: boolean
}

const refused = (cause: unknown): Refusal => ({ isFull: isFull(cause) })

// The browser compresses what it stores, and gives random bytes in parts of 64 KiB at most.
const part = 65_536
const incompressible = (bytes: number) => {
  const all = new Uint8Array(bytes)
  A.forEach(A.range(0, Math.ceil(bytes / part) - 1), (at) => {
    crypto.getRandomValues(all.subarray(at * part, (at + 1) * part))
  })
  return all
}

const opened = (name: string): Effect.Effect<IDBDatabase, Refusal, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.callback<IDBDatabase, Refusal>((resume) => {
      const request = indexedDB.open(name)
      request.onupgradeneeded = () => {
        request.result.createObjectStore(store)
      }
      request.onsuccess = () => resume(Effect.succeed(request.result))
      request.onerror = () => resume(Effect.fail(refused(request.error)))
    }),
    (database) => Effect.sync(() => database.close())
  )

/**
 * Stores the reserve unless it is there. One transaction writes it, so it is whole or missing.
 *
 * @category constructors
 */
export const keep = Effect.fn("Reserve.keep")(function* (
  reserve: Reserve
): Effect.fn.Return<void, Refusal, Scope.Scope> {
  const database = yield* opened(reserve.name)
  yield* Effect.callback<void, Refusal>((resume) => {
    const transaction = database.transaction(store, "readwrite")
    const kept = transaction.objectStore(store)
    const found = kept.getKey(key)
    found.onsuccess = () => {
      if (O.isNone(O.fromUndefinedOr(found.result))) kept.put(incompressible(reserve.bytes), key)
    }
    transaction.oncomplete = () => resume(Effect.void)
    transaction.onabort = () => resume(Effect.fail(refused(transaction.error)))
  })
}, Effect.scoped)

/**
 * Deletes the reserve. One that is missing already is no failure.
 *
 * @category constructors
 */
export const giveUp = (reserve: Reserve): Effect.Effect<void, Refusal> =>
  Effect.callback((resume) => {
    const request = indexedDB.deleteDatabase(reserve.name)
    request.onsuccess = () => resume(Effect.void)
    request.onerror = () => resume(Effect.fail(refused(request.error)))
  })
