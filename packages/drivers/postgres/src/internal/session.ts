/**
 * Drizzle's Effect session over one leased `pg` client.
 *
 * **Details**
 *
 * `drizzle-orm/effect-postgres` imports `@effect/sql-pg`, which this workspace does not hold, so the session is the
 * driver's own. A statement is sent on the client it was given and nowhere else, which is what keeps every query of a
 * transaction on the transaction's connection.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { EmptyRelations } from "drizzle-orm"
import type { EffectDrizzleQueryError, EffectLoggerShape, QueryEffectHKTBase } from "drizzle-orm/effect-core"
import { nodePgCodecs } from "drizzle-orm/node-postgres/codecs"
import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres/session"
import { nodePgRawTextTypes } from "drizzle-orm/node-postgres/session"
import { PgDialect } from "drizzle-orm/pg-core"
import { PgEffectDatabase, PgEffectPreparedQuery, PgEffectSession } from "drizzle-orm/pg-core/effect"
import type { PoolClient } from "pg"

import { PostgresFailure } from "../Postgres.errors.ts"

/**
 * What a query built here fails with, and that it asks for no service.
 *
 * @category models
 */
export interface PostgresQueryHKT extends QueryEffectHKTBase {
  readonly error: EffectDrizzleQueryError
  readonly context: never
}

/**
 * Drizzle's builders over one connection, with no relations.
 *
 * @category models
 */
export type PostgresBuilders = PgEffectDatabase<PostgresQueryHKT, NodePgQueryResultHKT>

type Session = PgEffectSession<PostgresQueryHKT, NodePgQueryResultHKT>

const refused = () => PostgresFailure.make({ during: "Transaction" })

class LeasedSession extends PgEffectSession<PostgresQueryHKT, NodePgQueryResultHKT> {
  readonly #client: PoolClient
  readonly #logger: EffectLoggerShape

  constructor({ client, dialect, logger }: LeasedClient & { readonly dialect: PgDialect }) {
    super(dialect)
    this.#client = client
    this.#logger = logger
  }

  // PostgreSQL's own error quotes the row it refused, so it goes no further than here.
  readonly prepareQuery: Session["prepareQuery"] = (query, mode, _name, mapper) =>
    new PgEffectPreparedQuery(
      (params) =>
        Effect.tryPromise({
          try: () =>
            this.#client.query(
              { text: query.sql, types: nodePgRawTextTypes, ...(mode === "arrays" ? { rowMode: "array" } : {}) },
              params
            ),
          catch: refused
        }).pipe(Effect.map((result) => (mode === "raw" ? result : result.rows))),
      query,
      mapper,
      mode,
      this.#logger,
      false
    )

  // The service opens the one transaction there is, and `Builders` never offers this.
  readonly transaction: Session["transaction"] = () => Effect.die(refused())
}

const relations: EmptyRelations = {}

/**
 * The connection the builders send on, and what logs their queries.
 *
 * @category models
 */
export interface LeasedClient {
  readonly client: PoolClient
  readonly logger: EffectLoggerShape
}

/**
 * The builders whose every query runs on `client`.
 *
 * @category constructors
 */
export const buildersOn = ({ client, logger }: LeasedClient): PostgresBuilders => {
  const dialect = new PgDialect({ codecs: nodePgCodecs })
  return new PgEffectDatabase(dialect, new LeasedSession({ client, dialect, logger }), relations)
}
