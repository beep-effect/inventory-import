/**
 * An ontology's facts as a property graph, in any database that speaks openCypher: a node per individual, an edge per
 * pair of a property between individuals, and a node property per data value. What a reader must not break: every name
 * reaches a query through `named`, which strips the backtick that would end the identifier, and every value through the
 * query's parameters, never its text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { evaluate } from "./Evaluate.ts"
import type { ClassExpression, NamedClass, NamedProperty, PropertyExpression } from "./Expression.ts"
import { Characteristic, isDataProperty, isNamedClass } from "./Expression.ts"
import type { Store as OntologyStore } from "./Store.ts"
import { NotListable, StoreError, ofTerms } from "./Store.ts"
import type { Ontology, StoreKey } from "./Vocabulary.ts"
import { $I } from "./internal/identity.ts"

/**
 * One row of a query's result: what its `RETURN` names, by name.
 *
 * @category models
 */
export type Row = Readonly<Record<string, unknown>>

/**
 * An openCypher query and the parameters it names. Every value a query uses is a parameter, never its text.
 *
 * @category models
 */
export class Query extends S.Opaque<Query, { readonly brand: unique symbol }>()(
  S.Struct({
    statement: S.String.pipe(
      S.annotateKey({ description: "The openCypher text, which names its values as parameters" })
    ),
    parameters: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "The values the statement names, by name" }),
      S.withConstructorDefault(Effect.succeed({}))
    )
  }).pipe($I.annotate("Query", { description: "An openCypher query and the parameters it names." }))
) {}

export declare namespace Query {
  /**
   * A query as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly statement: string
    readonly parameters: { readonly [name: string]: unknown }
  }
}

/**
 * What a graph database does for a `PropertyGraph.Store`.
 *
 * @category services
 */
export interface DatabaseShape {
  /** Run an openCypher query and give back its rows. */
  readonly query: (query: Query) => Effect.Effect<ReadonlyArray<Row>, StoreError>
}

/**
 * The graph database a `PropertyGraph.Store` keeps its facts in: it runs an openCypher query with its parameters and
 * gives back the rows.
 *
 * @category services
 */
export class Database extends Context.Service<Database, DatabaseShape>()($I.id("Database")) {}

/**
 * The label every individual's node has: a node is found by it and its `id`.
 *
 * @category constants
 */
export const Individual = "Individual"
/**
 * The label of a node that holds one data value, in its `value`.
 *
 * @category constants
 */
export const Literal = "Literal"

/** A name as an openCypher identifier. */
const named = (name: string): string => `\`${Str.replaceAll("`", "")(name)}\``

/** What a node property's name starts with when it says the node was declared to be of a class. */
const declaredPrefix = "declared "

/** The node property that says an individual was declared to be of a class. */
const declaredAs = (cls: string): string => named(`${declaredPrefix}${cls}`)

/** A value a graph keeps. */
type Value = string | number | boolean

/** A value, when it is one a graph keeps. */
const checked: {
  (what: string): (value: unknown) => Effect.Effect<Value, StoreError>
  (value: unknown, what: string): Effect.Effect<Value, StoreError>
} = dual(2, (value: unknown, what: string): Effect.Effect<Value, StoreError> =>
  P.isString(value) || P.isNumber(value) || P.isBoolean(value)
    ? Effect.succeed(value)
    : Effect.fail(StoreError.make({ message: `A graph keeps text, numbers and booleans: ${what} is none of them.` }))
)

/** The labels an individual of a class is given: its class's, when the class has a name, or `Individual` again. */
const labelOf = (expression: ClassExpression): string =>
  O.liftPredicate(expression, isNamedClass).pipe(
    O.match({ onNone: () => `:${Individual}`, onSome: (cls) => `:${named(cls.name)}` })
  )

/** The node of an individual of a class, made when it is missing, as `as`, found by the parameter `id`. */
const node: {
  (as: string, id: string): (expression: ClassExpression) => string
  (expression: ClassExpression, as: string, id: string): string
} = dual(
  3,
  (expression: ClassExpression, as: string, id: string): string =>
    `MERGE (${as}:${Individual} {id: $${id}}) SET ${as}${labelOf(expression)}`
)

/** A subject and a value of a property. */
type Pair = readonly [subject: unknown, value: unknown]

/** A value under the name it is gathered by. */
type Keyed<V> = readonly [key: string, value: V]

/** Values gathered by their names, in the order they came. */
const byKey = <V>(entries: ReadonlyArray<Keyed<V>>): Readonly<Record<string, ReadonlyArray<V>>> =>
  R.map(
    A.groupBy(entries, ([key]) => key),
    A.map(([, value]) => value)
  )

/** The properties a node was read with, but its `id`. */
const saidOf = (said: unknown): ReadonlyArray<Keyed<unknown>> =>
  P.isObject(said) ? A.filter(R.toEntries(said), ([key]) => key !== "id") : A.empty()

/**
 * A store that keeps an ontology's facts as a property graph:
 *
 * - an individual is a node labelled `Individual`, with its `id`, and labelled with each class it is stated or declared
 *   to be of;
 * - a pair of a property between individuals is an edge named after the property;
 * - a data value is a node property named after the property, or, when the property may have several, an edge to a
 *   `Literal` node holding it.
 *
 * So the graph is one anything that speaks openCypher can traverse, knowing nothing of the ontology. The store's own
 * reads load the facts and answer over them as `Ontology.MemoryStore` does: every expression has an answer, and each
 * read costs a scan of the graph.
 *
 * **Example:** Keep the bank's facts in a graph
 * ```typescript
 * const BankStore = PropertyGraph.Store(BankOntology).pipe(
 *   Layer.provide(OntologyAWS.Neptune(graph)),
 * );
 * ```
 *
 * **Example:** Traverse it without the ontology
 * ```cypher
 * MATCH (a:Account)-[:HeldBy]->(c:Customer {id: 'sam'}) WHERE a.Balance < 0 RETURN a.id
 * ```
 *
 * @category layers
 */
export const Store = <Name extends string>(
  ontology: Ontology<Name, any>
): Layer.Layer<StoreKey<Name>, never, Database> =>
  Layer.effect(
    ontology.Store,
    Effect.gen(function* () {
      const database = yield* Database
      const run = database.query

      /** What the ontology says of a property: its own listing, or the property as given when it lists none. */
      const said = (property: NamedProperty<string, any, any>): Effect.Effect<NamedProperty<string, any, any>> =>
        R.get(ontology.properties, property.name).pipe(
          Effect.fromOption,
          Effect.orElseSucceed(() => property)
        )

      const facts = Effect.gen(function* () {
        const edges = yield* run(
          Query.make({
            statement: `MATCH (s:${Individual})-[r]->(o) RETURN type(r) AS property, s.id AS subject, o.id AS individual, o.value AS value, '${Literal}' IN labels(o) AS literal`
          })
        )
        const nodes = yield* run(
          Query.make({ statement: `MATCH (n:${Individual}) RETURN n.id AS id, properties(n) AS said` })
        )
        const linked = A.map(edges, (edge): Keyed<Pair> => [
          String(edge.property),
          [edge.subject, edge.literal === true ? edge.value : edge.individual]
        ])
        const [declared, held] = A.partition(
          A.flatMap(nodes, ({ id, said }) =>
            A.map(saidOf(said), ([key, value]): Result.Result<Keyed<unknown>, Keyed<Pair>> =>
              Str.startsWith(declaredPrefix)(key)
                ? Result.succeed([Str.slice(declaredPrefix.length)(key), id])
                : Result.fail([key, [id, value]])
            )
          ),
          identity
        )
        const pairs = byKey(A.appendAll(linked, held))
        const individuals = byKey(declared)
        return evaluate(ontology, {
          pairs: (property) => R.get(pairs, property).pipe(A.fromOption, A.flatten),
          individuals: (cls) => R.get(individuals, cls).pipe(A.fromOption, A.flatten)
        })
      })

      const store: OntologyStore = {
        assert: dual(
          3,
          Effect.fn("PropertyGraph.Store.assert")(function* (
            given: NamedProperty<string, any, any>,
            subject: unknown,
            value: unknown
          ): Effect.fn.Return<void, StoreError> {
            const property = yield* said(given)
            const edge = named(property.name)
            const parameters = {
              subject: yield* checked(subject, `a subject of ${property.name}`),
              value: yield* checked(value, `a value of ${property.name}`)
            }
            const functional = A.contains(property.characteristics, Characteristic.Enum.Functional)
            const from = node(property.domain, "s", "subject")
            const unlinked = functional
              ? [`MATCH (s:${Individual} {id: $subject})-[r:${edge}]->(o) WHERE o.id <> $value DELETE r`]
              : A.empty<string>()
            const statements = isDataProperty(property)
              ? [
                  functional
                    ? `${from}, s.${edge} = $value`
                    : `${from} MERGE (v:${Literal} {value: $value}) MERGE (s)-[:${edge}]->(v)`
                ]
              : A.append(unlinked, `${from} ${node(property.range, "o", "value")} MERGE (s)-[:${edge}]->(o)`)
            yield* Effect.forEach(statements, (statement) => run(Query.make({ statement, parameters })), {
              discard: true,
              concurrency: 1
            })
          })
        ),
        retract: dual(
          3,
          Effect.fn("PropertyGraph.Store.retract")(function* (
            given: NamedProperty<string, any, any>,
            subject: unknown,
            which: O.Option<unknown>
          ): Effect.fn.Return<void, StoreError> {
            const property = yield* said(given)
            const edge = named(property.name)
            const id = yield* checked(subject, `a subject of ${property.name}`)
            const value = yield* which.pipe(O.map(checked(`a value of ${property.name}`)), Effect.transposeOption)
            const parameters = { subject: id, ...R.getSomes({ value }) }
            const where = (column: string): string => (O.isSome(value) ? ` WHERE ${column} = $value` : "")
            const data = isDataProperty(property)
            const statement =
              data && A.contains(property.characteristics, Characteristic.Enum.Functional)
                ? `MATCH (s:${Individual} {id: $subject})${where(`s.${edge}`)} REMOVE s.${edge}`
                : `MATCH (s:${Individual} {id: $subject})-[r:${edge}]->(o)${where(`o.${data ? "value" : "id"}`)} DELETE r`
            yield* run(Query.make({ statement, parameters }))
          })
        ),
        declare: dual(
          2,
          Effect.fn("PropertyGraph.Store.declare")(function* (
            cls: NamedClass<string, any>,
            individual: unknown
          ): Effect.fn.Return<void, StoreError> {
            const id = yield* checked(individual, `an individual of ${cls.name}`)
            yield* run(
              Query.make({ statement: `${node(cls, "n", "id")}, n.${declaredAs(cls.name)} = true`, parameters: { id } })
            )
          })
        ),
        undeclare: dual(
          2,
          Effect.fn("PropertyGraph.Store.undeclare")(function* (
            cls: NamedClass<string, any>,
            individual: unknown
          ): Effect.fn.Return<void, StoreError> {
            const id = yield* checked(individual, `an individual of ${cls.name}`)
            yield* run(
              Query.make({
                statement: `MATCH (n:${Individual} {id: $id}) REMOVE n.${declaredAs(cls.name)}`,
                parameters: { id }
              })
            )
          })
        ),
        members: (expression) =>
          Effect.flatMap(facts, (evaluation) =>
            evaluation.members(expression).pipe(
              Effect.fromOption,
              Effect.mapError(() => NotListable.make({}))
            )
          ),
        has: dual(2, (expression: ClassExpression, individual: unknown) =>
          Effect.map(facts, (evaluation) => evaluation.has(expression, individual))
        ),
        values: dual(2, (property: PropertyExpression, subject: unknown) =>
          Effect.map(facts, (evaluation) => evaluation.values(property, subject))
        ),
        subjects: dual(2, (property: PropertyExpression, value: unknown) =>
          Effect.map(facts, (evaluation) => evaluation.subjects(property, value))
        ),
        violations: Effect.map(facts, (evaluation) => evaluation.violations())
      }
      return ofTerms(store)
    })
  )

/**
 * A Neo4j server, as its Query API is reached.
 *
 * @category models
 */
export class Neo4jServer extends S.Opaque<Neo4jServer, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(
      S.annotateKey({ description: "The server's HTTP endpoint, such as `https://abc123.databases.neo4j.io`" })
    ),
    database: S.String.pipe(
      S.annotateKey({ description: "The database to keep the graph in" }),
      S.withConstructorDefault(Effect.succeed("neo4j"))
    )
  }).pipe($I.annotate("Neo4jServer", { description: "A Neo4j server, as its Query API is reached." }))
) {}

export declare namespace Neo4jServer {
  /**
   * A server as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly database: string
  }
}

/**
 * A password: as it is, redacted, or read when the layer is built, such as from `Config.Redacted`.
 *
 * @category models
 */
export type Secret<E, R> = string | Redacted.Redacted<string> | Effect.Effect<string | Redacted.Redacted<string>, E, R>

/**
 * The user queries run as, and the user's password.
 *
 * @category models
 */
export interface Login<E, R> {
  readonly user: string
  readonly password: Secret<E, R>
}

/**
 * Where a `PropertyGraph.Neo4j` runs its queries, and as whom: no login, for a server with no authentication.
 *
 * @category models
 */
export interface Neo4jOptions<E, R> {
  readonly server: Neo4jServer
  readonly login: O.Option<Login<E, R>>
}

/** Neo4j's refusal of a query. */
class Neo4jError extends S.Opaque<Neo4jError, { readonly brand: unique symbol }>()(
  S.Struct({ code: S.String, message: S.String }).pipe(
    $I.annotate("Neo4jError", { description: "Neo4j's refusal of a query." })
  )
) {}

/** The rows of Neo4j's answer: the names it returns, and a list of values per row in their order. */
class Neo4jData extends S.Opaque<Neo4jData, { readonly brand: unique symbol }>()(
  S.Struct({
    fields: S.Array(S.String).pipe(S.withDecodingDefaultKey(Effect.succeed([]))),
    values: S.Unknown.pipe(S.Array, S.Array, S.withDecodingDefaultKey(Effect.succeed([])))
  }).pipe($I.annotate("Neo4jData", { description: "The rows of Neo4j's answer to a query." }))
) {
  /** Each row, its values by the names the query returns. */
  static readonly rows = (data: Neo4jData): ReadonlyArray<Row> =>
    A.map(data.values, (row) => R.fromEntries(A.map(data.fields, (field, i): Keyed<unknown> => [field, row[i]])))
}

/** Neo4j's answer to a query: its rows, or what it refused. */
class Neo4jAnswer extends S.Opaque<Neo4jAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.OptionFromOptionalKey(Neo4jData),
    errors: S.Array(Neo4jError).pipe(S.withDecodingDefaultKey(Effect.succeed([])))
  }).pipe($I.annotate("Neo4jAnswer", { description: "Neo4j's answer to a query." }))
) {}

/**
 * A `PropertyGraph.Database` on Neo4j, over its Query API: a server you run (5.19 or later), or Neo4j Aura.
 *
 * **Example:** Keep the bank's facts in Neo4j Aura
 * ```typescript
 * export const BankStore = PropertyGraph.Store(BankOntology).pipe(
 *   Layer.provide(
 *     PropertyGraph.Neo4j({
 *       server: PropertyGraph.Neo4jServer.make({ url: "https://abc123.databases.neo4j.io" }),
 *       login: Option.some({ user: "neo4j", password: Config.Redacted("NEO4J_PASSWORD") }),
 *     }),
 *   ),
 * );
 * ```
 *
 * @category layers
 */
export const Neo4j = <E = never, R = never>(
  options: Neo4jOptions<E, R>
): Layer.Layer<Database, E, HttpClient.HttpClient | R> =>
  Layer.effect(
    Database,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient
      const login = yield* options.login.pipe(
        O.map(({ user, password }) =>
          (Effect.isEffect(password) ? password : Effect.succeed(password)).pipe(
            Effect.map((secret) => ({ user, password: secret }))
          )
        ),
        Effect.transposeOption
      )
      const endpoint = `${Str.replace(/\/+$/, "")(options.server.url)}/db/${options.server.database}/query/v2`
      const query: DatabaseShape["query"] = Effect.fn("PropertyGraph.Neo4j.query")(function* ({
        statement,
        parameters
      }: Query): Effect.fn.Return<ReadonlyArray<Row>, StoreError> {
        const refused = (cause: unknown) => StoreError.make({ message: `Neo4j refused: ${statement}`, cause })
        const refusedFor = (detail: string) => (cause: unknown) =>
          StoreError.make({ message: `Neo4j refused (${detail}): ${statement}`, cause })
        const request = HttpClientRequest.post(endpoint).pipe(
          HttpClientRequest.acceptJson,
          HttpClientRequest.bodyJsonUnsafe({ statement, parameters })
        )
        const response = yield* client
          .execute(
            O.match(login, {
              onNone: () => request,
              onSome: ({ user, password }) => HttpClientRequest.basicAuth(request, user, password)
            })
          )
          .pipe(Effect.mapError(refused))
        const answer = yield* response.json.pipe(
          Effect.flatMap(S.decodeUnknownEffect(Neo4jAnswer)),
          Effect.mapError(refusedFor(`status ${response.status}`))
        )
        return yield* A.match(answer.errors, {
          onEmpty: () => Effect.succeed(answer.data.pipe(A.fromOption, A.flatMap(Neo4jData.rows))),
          onNonEmpty: (errors) => {
            const error = A.headNonEmpty(errors)
            return Effect.fail(refusedFor(`${error.code}: ${error.message}`)(answer))
          }
        })
      })
      return Database.of({ query })
    })
  )
