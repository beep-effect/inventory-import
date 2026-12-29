/**
 * One connection of the pool, held for one transaction.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Ref from "effect/Ref"

import type { Pool, PoolClient } from "pg"

import { PostgresFailure } from "../Postgres.errors.ts"

const refused = (during: PostgresFailure["during"]) => () => PostgresFailure.make({ during })

/**
 * A connection of the pool, and whether a transaction may still be open on it.
 *
 * @category models
 */
export interface Lease {
  readonly client: PoolClient
  readonly uncertain: Ref.Ref<boolean>
}

/**
 * Takes a connection until the scope closes.
 *
 * **Details**
 *
 * The pool lends it again only when every BEGIN, COMMIT and ROLLBACK sent on it was answered. Otherwise the pool closes
 * it, because the next transaction could run inside one that is still open and store its writes.
 *
 * @category programs
 */
export const lease = (pool: Pool) =>
  Effect.acquireRelease(
    Effect.all(
      {
        client: Effect.tryPromise({ try: () => pool.connect(), catch: refused("Connect") }),
        uncertain: Ref.make(false)
      },
      { concurrency: 1 }
    ),
    ({ client, uncertain }) =>
      uncertain.pipe(
        Ref.get,
        Effect.map((close) => client.release(close))
      )
  )

const send = ({ held, statement }: { readonly held: Lease; readonly statement: "BEGIN" | "COMMIT" | "ROLLBACK" }) =>
  Effect.tryPromise({ try: () => held.client.query(statement), catch: refused("Transaction") }).pipe(
    Effect.tapError(() => Ref.set(held.uncertain, true))
  )

// PostgreSQL answers COMMIT with the tag ROLLBACK, and no error, when a statement of the transaction had failed.
const commit = (held: Lease) =>
  send({ held, statement: "COMMIT" }).pipe(
    Effect.filterOrFail((answer) => answer.command === "COMMIT", refused("Transaction")),
    Effect.asVoid
  )

const rollback = (held: Lease) =>
  send({ held, statement: "ROLLBACK" }).pipe(
    Effect.ignore({ log: "Debug", message: "A connection was closed instead of rolled back" })
  )

/**
 * Runs the effect between BEGIN and COMMIT. Its result is delivered only after the commit was answered. A failure, a
 * defect and an interruption all roll back.
 *
 * @category programs
 */
export const inTransaction = <T, E, Env>({
  held,
  run
}: {
  readonly held: Lease
  readonly run: Effect.Effect<T, E, Env>
}): Effect.Effect<T, E | PostgresFailure, Env> =>
  Effect.acquireUseRelease(
    send({ held, statement: "BEGIN" }),
    () => run,
    (_, exit) => (Exit.isSuccess(exit) ? commit(held) : rollback(held))
  )
