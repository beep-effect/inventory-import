/**
 * An ontology's property graph in a database reached over Bolt: Memgraph, or Neo4j where its HTTP endpoint is not.
 * Every value a query uses stays one of the driver's parameters, never part of the query's text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import * as PropertyGraph from "./PropertyGraph.ts"
import { StoreError } from "./Store.ts"
import { $I } from "./internal/identity.ts"

/**
 * A server reached over Bolt, and the database the graph is kept in.
 *
 * @category models
 */
export class BoltServer extends S.Opaque<BoltServer, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(
      S.annotateKey({
        description: "The server's Bolt address, such as `bolt://host:7687` or `neo4j+s://abc123.databases.neo4j.io`"
      })
    ),
    database: S.String.pipe(
      S.annotateKey({ description: "The database to keep the graph in, where the server has several" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("BoltServer", { description: "A server reached over Bolt, and the database the graph is kept in." })
  )
) {}

export declare namespace BoltServer {
  /**
   * A server as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly database?: string
  }
}

/**
 * Where a Bolt `PropertyGraph.Database` runs its queries, and as whom: no login, for a server with no
 * authentication.
 *
 * @category models
 */
export interface BoltOptions<E, R> {
  readonly server: BoltServer
  readonly login: O.Option<PropertyGraph.Login<E, R>>
}

/**
 * A `PropertyGraph.Database` over the Bolt protocol, through `neo4j-driver`. Each query opens a connection and closes
 * it, so nothing is held between requests. The driver gives a 64-bit integer as a number.
 *
 * Bolt is a TCP protocol the driver speaks from Node.js and Bun. It does not run in a Cloudflare Worker: there, use
 * `PropertyGraph.Neo4j` over HTTP.
 *
 * **Example:** Keep the bank's facts in Memgraph
 * ```typescript
 * export const BankStore = PropertyGraph.Store(BankOntology).pipe(
 *   Layer.provide(
 *     OntologyBolt.Database({
 *       server: OntologyBolt.BoltServer.make({ url: "bolt://memgraph.internal:7687" }),
 *       login: Option.some({ user: "memgraph", password: Config.Redacted("MEMGRAPH_PASSWORD") }),
 *     }),
 *   ),
 * );
 * ```
 *
 * @category layers
 */
export const Database = <E = never, R = never>(options: BoltOptions<E, R>): Layer.Layer<PropertyGraph.Database, E, R> =>
  Layer.effect(
    PropertyGraph.Database,
    Effect.gen(function* () {
      const login = yield* options.login.pipe(
        O.map(({ user, password }) =>
          (Effect.isEffect(password) ? password : Effect.succeed(password)).pipe(
            Effect.map((secret) => ({ user, password: secret }))
          )
        ),
        Effect.transposeOption
      )
      const query: PropertyGraph.DatabaseShape["query"] = Effect.fn("Bolt.query")(function* ({
        statement,
        parameters
      }: PropertyGraph.Query): Effect.fn.Return<ReadonlyArray<PropertyGraph.Row>, StoreError> {
        const refused = (cause: unknown) =>
          StoreError.make({
            message: `The graph database refused${P.isError(cause) ? ` (${cause.message})` : ""}: ${statement}`,
            cause
          })
        return yield* Effect.acquireUseRelease(
          Effect.tryPromise({ try: () => import("neo4j-driver"), catch: refused }).pipe(
            Effect.flatMap(({ default: neo4j }) =>
              Effect.try({
                try: () =>
                  neo4j.driver(
                    options.server.url,
                    O.match(login, {
                      onNone: () => undefined,
                      onSome: ({ user, password }) =>
                        neo4j.auth.basic(user, Redacted.isRedacted(password) ? Redacted.value(password) : password)
                    }),
                    { disableLosslessIntegers: true }
                  ),
                catch: refused
              })
            )
          ),
          (driver) =>
            Effect.tryPromise({
              try: () =>
                O.match(options.server.database, {
                  onNone: () => driver.executeQuery(statement, parameters),
                  onSome: (database) => driver.executeQuery(statement, parameters, { database })
                }),
              catch: refused
            }).pipe(Effect.map((result) => A.map(result.records, (record) => record.toObject()))),
          (driver) => Effect.promise(() => driver.close())
        )
      })
      return PropertyGraph.Database.of({ query })
    })
  )
