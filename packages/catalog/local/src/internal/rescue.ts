/**
 * Carries out one request, and makes room once when the browser refused to store it.
 *
 * **Details**
 *
 * After a refusal the engine holds changes that were never saved, so it is thrown away and the last save is opened
 * again under the same lock. Nothing the person saved is deleted to make room: not the draft, its choices, how they
 * were delivered or the copy of the inventory.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import type { Refusal } from "./refusal.ts"

const isFull = (failure: Refusal): boolean => DatabaseFailure.is(failure) && failure.because === "Full"

/** Whether the last save has to be opened for writing before the change can be tried again. */
const needsWriting = (failure: Refusal): boolean =>
  isFull(failure) || (DatabaseFailure.is(failure) && failure.during === "ReadOnly")

/** Opens the last save for writing, with the room of the reserve when the disk was full. */
const makeRoom = Effect.fn("PrivateDraft.makeRoom")(function* (
  failure: Refusal
): Effect.fn.Return<void, DatabaseFailure, Database> {
  const db = yield* Database
  yield* db.discard
  if (isFull(failure))
    yield* db.giveUpReserve.pipe(
      Effect.ignoreCause({ log: "Warn", message: "The reserve could not be deleted, so the save is tried without it" })
    )
  yield* db.open("Writing")
})

/**
 * Answers a request, and tries one that changes something a second time after a refusal to store.
 *
 * **Details**
 *
 * A question on a closed database opens the last save for reading only, which needs no room and leaves the reserve
 * alone. A change on a database that is open for reading only opens it for writing first, whatever the browser said when
 * it refused. Every other failure is answered as it is.
 *
 * **Gotchas**
 *
 * `pause` ends whatever else writes to the database, and nothing here starts it again: only a change that was saved
 * should.
 *
 * @category programs
 */
export const withRescue = Effect.fn("PrivateDraft.withRescue")(function* <A, Env>(input: {
  readonly attempt: Effect.Effect<A, Refusal, Env>
  readonly changes: boolean
  /** Whether this browser may still do it. Asked before the reserve is spent. */
  readonly guard: Effect.Effect<void, DatabaseFailure>
  readonly pause: Effect.Effect<void>
}): Effect.fn.Return<A, Refusal, Env | Database> {
  const { attempt, changes, guard, pause } = input
  const db = yield* Database
  const first = yield* Effect.result(attempt)
  if (Result.isSuccess(first)) return first.success
  const access = yield* db.access
  if (O.isSome(access) && !needsWriting(first.failure)) return yield* first.failure
  yield* guard
  yield* pause
  yield* changes ? makeRoom(first.failure) : db.open("Reading")
  return yield* attempt
})
