/**
 * One connection of the pool, held for one transaction.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"

import type { Pool, PoolClient } from "pg"

import { PostgresFailure } from "../Postgres.errors.ts"

const refused = (during: PostgresFailure["during"]) => () => PostgresFailure.make({ during })

/**
 * Takes a connection until the scope closes. The pool closes one that was lost instead of lending it again.
 *
 * @category programs
 */
export const lease = (pool: Pool) =>
  Effect.acquireRelease(Effect.tryPromise({ try: () => pool.connect(), catch: refused("Connect") }), (client) =>
    Effect.sync(() => client.release())
  )

const send = ({
  client,
  statement
}: {
  readonly client: PoolClient
  readonly statement: "BEGIN" | "COMMIT" | "ROLLBACK"
}) => Effect.tryPromise({ try: () => client.query(statement), catch: refused("Transaction") })

// PostgreSQL answers COMMIT with the tag ROLLBACK, and no error, when a statement of the transaction had failed.
const commit = (client: PoolClient) =>
  send({ client, statement: "COMMIT" }).pipe(
    Effect.filterOrFail((answer) => answer.command === "COMMIT", refused("Transaction")),
    Effect.asVoid
  )

const rollback = (client: PoolClient) =>
  send({ client, statement: "ROLLBACK" }).pipe(
    Effect.ignore({ log: "Debug", message: "A connection was closed instead of rolled back" })
  )

/**
 * Runs the effect between BEGIN and COMMIT. Its result is delivered only after the commit was answered. A failure, a
 * defect and an interruption all roll back.
 *
 * @category programs
 */
export const inTransaction: {
  (client: PoolClient): <T, E, Env>(self: Effect.Effect<T, E, Env>) => Effect.Effect<T, E | PostgresFailure, Env>
  <T, E, Env>(self: Effect.Effect<T, E, Env>, client: PoolClient): Effect.Effect<T, E | PostgresFailure, Env>
} = dual(
  2,
  <T, E, Env>(self: Effect.Effect<T, E, Env>, client: PoolClient): Effect.Effect<T, E | PostgresFailure, Env> =>
    Effect.acquireUseRelease(
      send({ client, statement: "BEGIN" }),
      () => self,
      (_, exit) => (Exit.isSuccess(exit) ? commit(client) : rollback(client))
    )
)
