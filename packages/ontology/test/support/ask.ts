/**
 * A question asked of a graph in memory: the graph is loaded into a fresh Oxigraph store as N-Triples and the query
 * runs. Its answer is read as SPARQL Results JSON while the store is open and decoded into plain data, so nothing of
 * the store's memory outlives it, and a graph query (CONSTRUCT, DESCRIBE), which that format does not write, is
 * refused rather than read as an empty table. A SELECT comes back as the values of the variables asked for, in the
 * order the query gives them (`ask`); an ASK comes back as its boolean (`askWhether`). Each runner refuses what the
 * other answers, so a SELECT is never read as a yes and an ASK never as an empty table. Oxigraph does no reasoning, so a question answers only from the
 * triples it is given: a type a subclass gives is found only by a query that walks `rdfs:subClassOf*` over a graph
 * that holds the OWL file (decision 27).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import * as oxigraph from "oxigraph"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Triple } from "../../src/Graph.schema.ts"
import { $I } from "../../src/internal/identity.ts"

/**
 * A query that could not return the requested table or boolean
 *
 * **Details**
 *
 * Oxigraph cannot run the query or returns a different kind of result.
 *
 * @see {@link NotAsked.Encoded} for the tag and reason fields
 * @category models
 */
export class NotAsked extends S.TaggedError<NotAsked, { readonly brand: unique symbol }>(
  "@inventory/ontology/test/support/ask/NotAsked"
)(
  "NotAsked",
  { reason: S.String.pipe(S.annotateKey({ description: "Why the query could not return the requested result" })) },
  { description: "A query that could not return the requested table or boolean" }
) {
  static readonly is = S.is(this)
}
/** `NotAsked` on the wire. */
export declare namespace NotAsked {
  /**
   * The input representation of `NotAsked`.
   *
   * @see {@link NotAsked} for the schema that checks the `NotAsked` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotAsked"
    readonly reason: string
  }
}

/** A term a solution binds, as SPARQL Results JSON writes it: only its value is read. */
class Bound extends S.Opaque<Bound, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.String.pipe(
      S.annotateKey({ description: "The term's value: an IRI, a literal's text or a blank node's label" })
    )
  }).pipe($I.annotate("Bound", { description: "A term a solution binds" }))
) {}

/** A SELECT's answer: its solutions, each binding the variables it binds. */
class Table extends S.Opaque<Table, { readonly brand: unique symbol }>()(
  S.Struct({
    results: S.Struct({
      bindings: S.Array(S.Record(S.String, Bound)).pipe(
        S.annotateKey({ description: "The solutions, each by the variables it binds" })
      )
    }).pipe(S.annotateKey({ description: "What the SELECT found" }))
  }).pipe($I.annotate("Table", { description: "The solutions a SELECT returns" }))
) {}

/** An ASK's answer. */
class Answer extends S.Opaque<Answer, { readonly brand: unique symbol }>()(
  S.Struct({
    boolean: S.Boolean.pipe(S.annotateKey({ description: "Whether the ASK's pattern has a solution" }))
  }).pipe($I.annotate("Answer", { description: "The boolean an ASK returns" }))
) {}

/** What Oxigraph writes for a SELECT or an ASK, as SPARQL Results JSON. */
const Results = S.fromJsonString(S.Union([Table, Answer])).pipe(
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

/** What `query` over `graph` answers, read while the store is open: a table or a boolean. */
const run: {
  (query: string): (graph: ReadonlyArray<Triple>) => Effect.Effect<Table | Answer, NotAsked>
  (graph: ReadonlyArray<Triple>, query: string): Effect.Effect<Table | Answer, NotAsked>
} = dual(
  2,
  Effect.fnUntraced(function* (
    graph: ReadonlyArray<Triple>,
    query: string
  ): Effect.fn.Return<Table | Answer, NotAsked> {
    const text = A.join(
      A.map(graph, (triple) => `${Triple.lineOf(triple)} .\n`),
      ""
    )
    const refused = (cause: unknown) => NotAsked.make({ reason: String(cause) })
    return yield* Effect.acquireUseRelease(
      Effect.try({ try: () => new oxigraph.Store(), catch: refused }),
      (store) =>
        Effect.try({
          try: (): unknown => {
            store.load(text, { format: "application/n-triples" })
            // A graph query has no results JSON: Oxigraph refuses it here, and it never reads as an empty table.
            return store.query(query, { results_format: "application/sparql-results+json" })
          },
          catch: refused
        }).pipe(Effect.flatMap((written) => Effect.mapError(Results.decodeUnknownEffect(written), refused))),
      (store) =>
        Effect.sync(() => {
          const dispose = Symbol.dispose in store ? store[Symbol.dispose] : undefined
          if (P.isFunction(dispose)) {
            dispose.call(store)
          }
        })
    )
  })
)

/** The rows a SELECT returns over `graph`: for each solution, the value of each of `variables`, unbound as "". */
export const ask: {
  (
    query: string,
    variables: ReadonlyArray<string>
  ): (graph: ReadonlyArray<Triple>) => Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, NotAsked>
  (
    graph: ReadonlyArray<Triple>,
    query: string,
    variables: ReadonlyArray<string>
  ): Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, NotAsked>
} = dual(
  3,
  Effect.fn("ask")(function* (
    graph: ReadonlyArray<Triple>,
    query: string,
    variables: ReadonlyArray<string>
  ): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, NotAsked> {
    const result = yield* run(graph, query)
    if (!("results" in result)) {
      return yield* NotAsked.make({ reason: "the query returned no table of solutions" })
    }
    return A.map(result.results.bindings, (solution) =>
      A.map(variables, (variable) =>
        O.match(R.get(solution, variable), { onNone: () => "", onSome: (term) => term.value })
      )
    )
  })
)

/** The answer an ASK gives over `graph`: true when its pattern has a solution there. */
export const askWhether: {
  (query: string): (graph: ReadonlyArray<Triple>) => Effect.Effect<boolean, NotAsked>
  (graph: ReadonlyArray<Triple>, query: string): Effect.Effect<boolean, NotAsked>
} = dual(
  2,
  Effect.fn("askWhether")(function* (graph: ReadonlyArray<Triple>, query: string): Effect.fn.Return<boolean, NotAsked> {
    const result = yield* run(graph, query)
    if (!("boolean" in result)) {
      return yield* NotAsked.make({ reason: "the query returned no boolean: it is not an ASK" })
    }
    return result.boolean
  })
)
